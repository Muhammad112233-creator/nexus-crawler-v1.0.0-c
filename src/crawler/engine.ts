import { fetchPage, type FetchOutcome } from '@/crawler/fetch-page'
import { extractLinks, parseHtml } from '@/crawler/parse'
import { ALLOW_ALL, isPathAllowed, parseRobots, type RobotsPolicy } from '@/crawler/robots'
import type {
  CrawlActivity,
  CrawlDeps,
  CrawlEvent,
  CrawlListener,
  CrawlLogEntry,
  CrawlSnapshot,
  CrawlStats,
  CrawlStatus,
  CrawlSummary,
  LogLevel,
  PageOutcome,
  PageResult,
  QueueItem,
  ResolvedCrawlConfig,
} from '@/crawler/types'
import { getOrigin, hasSkippedExtension, normalizeUrl, pathAndQuery } from '@/crawler/url'

/**
 * Breadth-first crawler. All side effects (network, clock, sleeping) are injected so the engine
 * can be tested deterministically against local fixtures.
 *
 * Guarantees, each covered by tests:
 * - only URLs on allowed origins are ever requested
 * - robots.txt is fetched once per origin and obeyed (unless the owner turned it off)
 * - at most `concurrencyPerOrigin` requests per origin, spaced by at least the request delay
 * - never more than `maxPages` page requests; robots.txt requests are not counted as pages
 * - failed requests are retried a bounded number of times; an origin that keeps failing is halted
 * - pause lets in-flight work finish, stop aborts it, both keep the queue so it can be saved
 */

const ROBOTS_MAX_BYTES = 512 * 1024
const MAX_CONSECUTIVE_FAILURES = 5
const MAX_BACKOFF_MS = 10_000
const RETRIABLE_STATUSES = new Set([429, 502, 503, 504])

const DISALLOW_ALL: RobotsPolicy = {
  rules: [{ allow: false, pattern: '/', segments: ['/'], anchored: false }],
  crawlDelaySeconds: null,
  matchedAgent: '*',
}

interface OriginState {
  inflight: number
  /** Earliest time (deps.now) the next request to this origin may start. */
  nextAt: number
  robots: Promise<RobotsPolicy | null> | null
  policy: RobotsPolicy | null
  robotsNote: string
  consecutiveFailures: number
  halted: boolean
}

export class CrawlEngine {
  private readonly config: ResolvedCrawlConfig
  private readonly deps: CrawlDeps
  private readonly allowed: Set<string>
  private readonly controller = new AbortController()
  private readonly listeners = new Set<CrawlListener>()
  private readonly origins = new Map<string, OriginState>()
  private readonly visited = new Set<string>()
  private readonly inflightItems = new Set<QueueItem>()
  private readonly tasks = new Set<Promise<void>>()
  private readonly statusCounts: Record<string, number> = {}
  private readonly haltedOrigins: Record<string, string> = {}
  private queue: QueueItem[] = []
  private waiters: Array<() => void> = []
  private finished: Promise<CrawlSummary> | null = null

  private status: CrawlStatus = 'idle'
  private activity: CrawlActivity = 'idle'
  private currentUrl: string | null = null
  private discovered = 0
  private processed = 0
  private succeeded = 0
  private failed = 0
  private skipped = 0
  private bytes = 0
  /** Page requests finished or in progress; compared with maxPages. */
  private budget = 0
  private inflight = 0
  private accumulatedMs = 0
  private runStartedAt: number | null = null
  private logSeq = 0
  private queueFullLogged = false
  private restored = false

  constructor(config: ResolvedCrawlConfig, deps: CrawlDeps, snapshot?: CrawlSnapshot) {
    this.config = config
    this.deps = deps
    this.allowed = new Set(config.allowedOrigins)
    if (snapshot) this.restore(snapshot)
  }

  // ---- public API -------------------------------------------------------------------------

  subscribe(listener: CrawlListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getStatus(): CrawlStatus {
    return this.status
  }

  getConfig(): ResolvedCrawlConfig {
    return this.config
  }

  getStats(): CrawlStats {
    const running = this.status === 'running' && this.runStartedAt !== null
    return {
      status: this.status,
      activity: this.activity,
      discovered: this.discovered,
      processed: this.processed,
      succeeded: this.succeeded,
      failed: this.failed,
      skipped: this.skipped,
      queueSize: this.queue.length,
      inflight: this.inflight,
      durationMs: this.accumulatedMs + (running ? Math.max(0, this.deps.now() - (this.runStartedAt ?? 0)) : 0),
      bytes: this.bytes,
      currentUrl: this.currentUrl,
      statusCounts: { ...this.statusCounts },
      haltedOrigins: { ...this.haltedOrigins },
    }
  }

  /** Starts the crawl. The returned promise resolves when the crawl ends (completed, stopped or failed). */
  start(): Promise<CrawlSummary> {
    if (this.finished) return this.finished
    this.status = 'running'
    this.activity = 'idle'
    this.runStartedAt = this.deps.now()
    this.emit({ type: 'status', status: 'running' })
    this.finished = this.run()
    return this.finished
  }

  pause(): void {
    if (this.status !== 'running') return
    this.accumulate()
    this.status = 'paused'
    this.activity = 'paused'
    this.log('info', 'Paused. Requests already in progress will finish; no new requests start.')
    this.emit({ type: 'status', status: 'paused' })
    this.emitProgress()
    this.notify()
  }

  resume(): void {
    if (this.status !== 'paused') return
    this.runStartedAt = this.deps.now()
    this.status = 'running'
    this.activity = 'idle'
    this.log('info', 'Resumed.')
    this.emit({ type: 'status', status: 'running' })
    this.notify()
  }

  /** Aborts in-flight requests. Their URLs go back to the queue so a snapshot can resume them. */
  stop(): void {
    if (this.status !== 'running' && this.status !== 'paused') return
    this.accumulate()
    this.status = 'stopped'
    this.log('warning', 'Stopped by the user.')
    this.emit({ type: 'status', status: 'stopped' })
    this.controller.abort()
    this.notify()
  }

  /** Drops every waiting URL. Requests in progress finish, then the crawl completes. */
  clearQueue(): number {
    if (this.status !== 'running' && this.status !== 'paused') return 0
    const dropped = this.queue.length
    if (dropped === 0) return 0
    this.queue = []
    this.skipped += dropped
    this.log('warning', `Queue cleared by the user (${dropped} URL${dropped === 1 ? '' : 's'} dropped).`)
    this.emitProgress()
    this.notify()
    return dropped
  }

  /** Serializable state for resuming later. In-flight URLs are included so none are lost. */
  snapshot(): CrawlSnapshot {
    return {
      version: 1,
      createdAt: this.deps.now(),
      config: this.config,
      queue: [...this.inflightItems, ...this.queue].map((item) => ({ ...item })),
      visited: [...this.visited],
      counters: {
        discovered: this.discovered,
        processed: this.processed,
        succeeded: this.succeeded,
        failed: this.failed,
        skipped: this.skipped,
        bytes: this.bytes,
      },
      statusCounts: { ...this.statusCounts },
    }
  }

  // ---- main loop ----------------------------------------------------------------------------

  private async run(): Promise<CrawlSummary> {
    try {
      if (this.restored) {
        this.log('info', `Resuming a saved crawl with ${this.queue.length} URL(s) waiting.`)
      } else {
        const origins = this.config.allowedOrigins.join(', ')
        this.log(
          'info',
          `Crawl started: ${this.config.seeds.length} seed URL(s), depth ${this.config.maxDepth}, up to ${this.config.maxPages} pages. Allowed: ${origins}.`,
        )
        for (const seed of this.config.seeds) this.enqueue(seed, 0, null)
      }
      if (!this.config.respectRobots) {
        this.log('warning', 'robots.txt is NOT being checked for this crawl (owner or written permission was declared).')
      }
      this.emitProgress()

      await this.dispatchLoop()
      await Promise.allSettled([...this.tasks])

      if (this.status !== 'stopped') {
        const left = this.queue.length
        if (left > 0) {
          this.skipped += left
          this.queue = []
          this.log('info', `${left} queued URL(s) were not visited because the page limit was reached.`)
        }
        this.status = 'completed'
      }
    } catch (error) {
      this.status = 'failed'
      this.log('error', `The crawl failed unexpectedly: ${error instanceof Error ? error.message : String(error)}`)
    }

    this.accumulate()
    this.activity = 'finished'
    this.currentUrl = null
    const stats = this.getStats()
    this.log(
      this.status === 'failed' ? 'error' : 'success',
      `Crawl ${this.status}: ${stats.succeeded} page(s) fetched, ${stats.failed} failed, ${stats.skipped} skipped.`,
    )
    this.emit({ type: 'status', status: this.status })
    this.emitProgress()
    return { status: this.status, stats }
  }

  private async dispatchLoop(): Promise<void> {
    for (;;) {
      if (this.status === 'stopped') return
      if (this.status === 'paused') {
        await this.waitForChange()
        continue
      }

      if (this.budget < this.config.maxPages) {
        const next = this.takeNext()
        if (next) {
          this.launch(next)
          continue
        }
      }

      if (this.inflight === 0) {
        // Nothing running and nothing dispatchable: the queue is empty, the page limit is
        // reached, or every remaining URL belongs to a halted origin.
        return
      }
      await this.waitForChange()
    }
  }

  private takeNext(): QueueItem | null {
    for (let index = 0; index < this.queue.length; index += 1) {
      const item = this.queue[index]
      if (!item) continue
      const origin = getOrigin(item.url)
      if (origin === null) continue
      const state = this.stateFor(origin)
      if (state.halted || state.inflight >= this.config.concurrencyPerOrigin) continue
      this.queue.splice(index, 1)
      return item
    }
    return null
  }

  private launch(item: QueueItem): void {
    const origin = getOrigin(item.url) ?? ''
    const state = this.stateFor(origin)
    state.inflight += 1
    this.inflight += 1
    this.budget += 1
    this.inflightItems.add(item)
    const task: Promise<void> = this.process(item, origin, state)
      .catch((error: unknown) => {
        this.log('error', `Internal error: ${error instanceof Error ? error.message : String(error)}`, item.url)
        this.recordPage(item, {
          outcome: 'parse_error',
          status: null,
          contentType: null,
          bytes: 0,
          durationMs: 0,
          title: null,
          linksFound: 0,
          linksQueued: 0,
          attempts: 1,
          error: 'Unexpected internal error while processing this page.',
        })
      })
      .finally(() => {
        state.inflight -= 1
        this.inflight -= 1
        this.inflightItems.delete(item)
        this.tasks.delete(task)
        this.emitProgress()
        this.notify()
      })
    this.tasks.add(task)
  }

  // ---- one URL ------------------------------------------------------------------------------

  private async process(item: QueueItem, origin: string, state: OriginState): Promise<void> {
    const signal = this.controller.signal

    if (this.config.respectRobots) {
      this.setActivity('checking-robots')
      const policy = await this.policyFor(origin, state)
      if (policy === null || signal.aborted) {
        this.requeue(item)
        return
      }
      if (!isPathAllowed(policy, pathAndQuery(item.url))) {
        this.budget -= 1
        this.skipped += 1
        this.log('info', `Skipped: ${state.robotsNote}`, item.url)
        this.emit({
          type: 'page',
          result: this.makeResult(item, {
            outcome: 'robots_disallowed',
            status: null,
            contentType: null,
            bytes: 0,
            durationMs: 0,
            title: null,
            linksFound: 0,
            linksQueued: 0,
            attempts: 0,
            error: state.robotsNote,
          }),
        })
        this.emitProgress()
        return
      }
    }

    if (state.halted) {
      this.budget -= 1
      this.skipped += 1
      return
    }

    let attempt = 0
    let fetched: FetchOutcome
    for (;;) {
      attempt += 1
      try {
        await this.pace(state)
      } catch {
        this.requeue(item)
        return
      }
      if (attempt === 1 && this.status === 'paused') {
        // Paused while waiting for the rate limit: hold this URL for after the resume.
        this.requeue(item)
        return
      }

      this.currentUrl = item.url
      this.setActivity('fetching')
      fetched = await fetchPage(this.deps.fetch, this.deps.now, item.url, {
        maxBytes: this.config.maxResponseBytes,
        timeoutMs: this.config.timeoutMs,
        truncate: false,
        requireHtml: true,
        signal,
      })
      state.nextAt = Math.max(state.nextAt, this.deps.now() + this.delayFor(state))

      if (fetched.outcome === 'aborted') {
        this.requeue(item)
        return
      }
      if (attempt <= this.config.maxRetries && isRetriable(fetched)) {
        this.log('warning', `Attempt ${attempt} failed (${describe(fetched)}). Retrying.`, item.url)
        try {
          await this.deps.sleep(backoff(attempt, fetched), signal)
        } catch {
          this.requeue(item)
          return
        }
        continue
      }
      break
    }

    await this.finishFetched(item, state, fetched, attempt)
  }

  private async finishFetched(item: QueueItem, state: OriginState, fetched: FetchOutcome, attempts: number): Promise<void> {
    let outcome: PageOutcome = fetched.outcome
    let error = fetched.error
    let title: string | null = null
    let linksFound = 0
    let linksQueued = 0

    if (outcome === 'ok' && fetched.text !== null) {
      try {
        const parsed = parseHtml(fetched.text)
        title = parsed.title
        const links = extractLinks(parsed.doc, item.url)
        linksFound = links.length
        if (parsed.nofollow) {
          this.log('info', 'This page asks crawlers not to follow its links (meta robots).', item.url)
        } else if (item.depth < this.config.maxDepth) {
          for (const link of links) {
            if (this.enqueue(link, item.depth + 1, item.url)) linksQueued += 1
          }
        }
        if (this.deps.onPage) {
          try {
            await this.deps.onPage({ url: item.url, depth: item.depth, status: fetched.status ?? 200, html: fetched.text, doc: parsed.doc })
          } catch (hookError) {
            this.log('warning', `Extraction failed: ${hookError instanceof Error ? hookError.message : String(hookError)}`, item.url)
          }
        }
      } catch (parseError) {
        outcome = 'parse_error'
        error = `The page could not be parsed (${parseError instanceof Error ? parseError.message : String(parseError)}).`
      }
    }

    this.updateOriginHealth(item, state, outcome, fetched.status)
    this.recordPage(item, {
      outcome,
      status: fetched.status,
      contentType: fetched.contentType,
      bytes: fetched.bytes,
      durationMs: fetched.durationMs,
      title,
      linksFound,
      linksQueued,
      attempts,
      ...(error !== undefined ? { error } : {}),
    })
  }

  private updateOriginHealth(item: QueueItem, state: OriginState, outcome: PageOutcome, status: number | null): void {
    if (outcome === 'ok') {
      state.consecutiveFailures = 0
      return
    }
    const unhealthy =
      outcome === 'timeout' || outcome === 'network_or_cors' || (status !== null && (status >= 500 || status === 429))
    if (!unhealthy) return
    state.consecutiveFailures += 1
    if (state.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES && !state.halted) {
      const origin = getOrigin(item.url) ?? ''
      this.haltOrigin(origin, state, `${state.consecutiveFailures} requests in a row failed`)
    }
  }

  private haltOrigin(origin: string, state: OriginState, reason: string): void {
    state.halted = true
    this.haltedOrigins[origin] = reason
    const remaining = this.queue.filter((item) => getOrigin(item.url) === origin)
    this.queue = this.queue.filter((item) => getOrigin(item.url) !== origin)
    this.skipped += remaining.length
    this.log('error', `Stopped crawling ${origin}: ${reason}. ${remaining.length} queued URL(s) skipped.`)
  }

  private recordPage(item: QueueItem, partial: Omit<PageResult, 'url' | 'depth' | 'timestamp' | 'foundOn'>): void {
    const result = this.makeResult(item, partial)
    this.processed += 1
    this.bytes += result.bytes
    if (result.outcome === 'ok') this.succeeded += 1
    else this.failed += 1
    const key = result.status !== null ? String(result.status) : result.outcome
    this.statusCounts[key] = (this.statusCounts[key] ?? 0) + 1
    this.currentUrl = null

    const summary =
      result.outcome === 'ok'
        ? `Fetched (${result.status}): ${result.linksFound} link(s), ${result.linksQueued} new.`
        : `Failed: ${result.error ?? result.outcome}`
    this.log(result.outcome === 'ok' ? 'success' : 'error', summary, item.url, result.status ?? undefined)
    this.emit({ type: 'page', result })
    this.emitProgress()
  }

  private makeResult(item: QueueItem, partial: Omit<PageResult, 'url' | 'depth' | 'timestamp' | 'foundOn'>): PageResult {
    return { url: item.url, depth: item.depth, foundOn: item.from, timestamp: this.deps.now(), ...partial }
  }

  /** Puts an unfetched URL back at the front of the queue (stop, pause, abort). */
  private requeue(item: QueueItem): void {
    this.budget -= 1
    const origin = getOrigin(item.url)
    if (origin !== null && this.stateFor(origin).halted) {
      this.skipped += 1
      return
    }
    this.queue.unshift(item)
  }

  // ---- queue --------------------------------------------------------------------------------

  private enqueue(url: string, depth: number, from: string | null): boolean {
    const normalized = normalizeUrl(url)
    if (normalized === null) return false
    const origin = getOrigin(normalized)
    if (origin === null || !this.allowed.has(origin)) return false
    if (hasSkippedExtension(new URL(normalized).pathname)) return false
    if (this.visited.has(normalized)) return false
    if (this.queue.length >= this.config.maxQueueSize) {
      if (!this.queueFullLogged) {
        this.queueFullLogged = true
        this.log('warning', `The queue is full (${this.config.maxQueueSize}). Further links are dropped.`)
      }
      return false
    }
    this.visited.add(normalized)
    this.queue.push({ url: normalized, depth, from })
    this.discovered += 1
    return true
  }

  private restore(snapshot: CrawlSnapshot): void {
    this.restored = true
    for (const url of snapshot.visited) this.visited.add(url)
    this.queue = snapshot.queue.filter((item) => {
      const origin = getOrigin(item.url)
      return origin !== null && this.allowed.has(origin)
    })
    this.discovered = snapshot.counters.discovered
    this.processed = snapshot.counters.processed
    this.succeeded = snapshot.counters.succeeded
    this.failed = snapshot.counters.failed
    this.skipped = snapshot.counters.skipped
    this.bytes = snapshot.counters.bytes
    this.budget = snapshot.counters.processed
    Object.assign(this.statusCounts, snapshot.statusCounts)
  }

  // ---- per-origin rate limiting and robots.txt ---------------------------------------------

  private stateFor(origin: string): OriginState {
    let state = this.origins.get(origin)
    if (!state) {
      state = {
        inflight: 0,
        nextAt: 0,
        robots: null,
        policy: null,
        robotsNote: 'Disallowed by robots.txt',
        consecutiveFailures: 0,
        halted: false,
      }
      this.origins.set(origin, state)
    }
    return state
  }

  private delayFor(state: OriginState): number {
    const robotsDelay = this.config.respectRobots && state.policy?.crawlDelaySeconds ? state.policy.crawlDelaySeconds * 1000 : 0
    return Math.max(this.config.requestDelayMs, robotsDelay)
  }

  /** Reserves the next request slot for the origin and waits for it. Rejects when stopped. */
  private async pace(state: OriginState): Promise<void> {
    const start = Math.max(this.deps.now(), state.nextAt)
    state.nextAt = start + this.delayFor(state)
    const wait = start - this.deps.now()
    if (wait > 0) {
      this.setActivity('waiting')
      await this.deps.sleep(wait, this.controller.signal)
    }
  }

  private policyFor(origin: string, state: OriginState): Promise<RobotsPolicy | null> {
    if (state.robots === null) state.robots = this.loadRobots(origin, state)
    return state.robots
  }

  private async loadRobots(origin: string, state: OriginState): Promise<RobotsPolicy | null> {
    const url = `${origin}/robots.txt`
    try {
      await this.pace(state)
    } catch {
      return null
    }
    const result = await fetchPage(this.deps.fetch, this.deps.now, url, {
      maxBytes: ROBOTS_MAX_BYTES,
      timeoutMs: this.config.timeoutMs,
      truncate: true,
      requireHtml: false,
      signal: this.controller.signal,
    })
    state.nextAt = Math.max(state.nextAt, this.deps.now())
    if (result.outcome === 'aborted') return null

    let policy: RobotsPolicy
    if (result.outcome === 'ok' && result.text !== null) {
      policy = parseRobots(result.text)
      const delay = policy.crawlDelaySeconds !== null ? ` Crawl-delay ${policy.crawlDelaySeconds}s is honoured.` : ''
      this.log('info', `Read robots.txt for ${origin}: ${policy.rules.length} rule(s).${delay}`, url, result.status ?? undefined)
    } else if (
      result.outcome === 'http_error' &&
      result.status !== null &&
      result.status >= 400 &&
      result.status < 500 &&
      result.status !== 429
    ) {
      policy = ALLOW_ALL
      this.log('info', `No robots.txt on ${origin} (HTTP ${result.status}); every path is treated as allowed.`, url, result.status)
    } else {
      policy = DISALLOW_ALL
      state.robotsNote = 'robots.txt could not be read, so this origin is treated as disallowed'
      this.log(
        'warning',
        `robots.txt for ${origin} could not be read (${result.error ?? describe(result)}) Nothing will be fetched from this origin.`,
        url,
      )
    }
    state.policy = policy
    return policy
  }

  // ---- bookkeeping --------------------------------------------------------------------------

  private accumulate(): void {
    if (this.runStartedAt !== null) {
      this.accumulatedMs += Math.max(0, this.deps.now() - this.runStartedAt)
      this.runStartedAt = null
    }
  }

  private setActivity(activity: CrawlActivity): void {
    if (this.status === 'running') this.activity = activity
  }

  private waitForChange(): Promise<void> {
    return new Promise((resolve) => {
      this.waiters.push(resolve)
    })
  }

  private notify(): void {
    const waiting = this.waiters
    this.waiters = []
    for (const resolve of waiting) resolve()
  }

  private emitProgress(): void {
    this.emit({ type: 'progress' })
  }

  private emit(event: CrawlEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event)
      } catch {
        // A faulty listener must never break the crawl.
      }
    }
  }

  private log(level: LogLevel, message: string, url?: string, status?: number): void {
    this.logSeq += 1
    const entry: CrawlLogEntry = {
      id: `log-${this.logSeq}`,
      timestamp: this.deps.now(),
      level,
      message,
      ...(url !== undefined ? { url } : {}),
      ...(status !== undefined ? { status } : {}),
    }
    this.emit({ type: 'log', entry })
  }
}

function isRetriable(fetched: FetchOutcome): boolean {
  if (fetched.outcome === 'timeout' || fetched.outcome === 'network_or_cors') return true
  return fetched.outcome === 'http_error' && fetched.status !== null && RETRIABLE_STATUSES.has(fetched.status)
}

function backoff(attempt: number, fetched: FetchOutcome): number {
  return fetched.retryAfterMs ?? Math.min(MAX_BACKOFF_MS, 1000 * 2 ** (attempt - 1))
}

function describe(fetched: FetchOutcome): string {
  return fetched.status !== null ? `HTTP ${fetched.status}` : fetched.outcome.replace(/_/g, ' ')
}
