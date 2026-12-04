import { validateCrawlConfig } from '@/crawler/config'
import { createDefaultDeps } from '@/crawler/deps'
import { CrawlEngine } from '@/crawler/engine'
import type { CrawlConfig, CrawlDeps, CrawlEvent, CrawlLogEntry, CrawlSnapshot, PageResult } from '@/crawler/types'
import { useCrawlStore } from '@/store/crawl-store'
import { extractFromDocument } from '@/extraction/extract'
import type { ExtractedRecord, RuleSet } from '@/extraction/types'
import { useHistoryStore } from '@/store/history-store'
import { useLeadsStore } from '@/store/leads-store'
import { useRulesStore } from '@/store/rules-store'
import { initialMetrics, useMetricsStore } from '@/store/metrics-store'

/**
 * Connects the crawler engine to the app. It owns the single active engine, copies its events into
 * the Zustand stores (throttled, so thousands of events do not mean thousands of renders) and
 * keeps the Dashboard metrics in step. The crawl keeps running while the user visits other pages
 * because this module, not a React component, owns it.
 */

const FLUSH_INTERVAL_MS = 100
const TICK_INTERVAL_MS = 500

export type StartResult = { ok: true; warnings: string[] } | { ok: false; errors: string[] }

let engine: CrawlEngine | null = null
let unsubscribe: (() => void) | null = null
let snapshot: CrawlSnapshot | null = null
let pendingPages: PageResult[] = []
let pendingLogs: CrawlLogEntry[] = []
let pendingRecords: ExtractedRecord[] = []
/** The rules in force for the current crawl. Fixed at start so editing rules mid-crawl cannot change results half way. */
/** History entry of the crawl in progress, and the lead totals when it began (to count what it added). */
let historyId: string | null = null
let historyBaseline = { added: 0, merged: 0, skippedSuppressed: 0 }
let activeRules: RuleSet | null = null
let flushTimer: ReturnType<typeof setTimeout> | null = null
let tickTimer: ReturnType<typeof setInterval> | null = null
let depsFactory: () => CrawlDeps = createDefaultDeps

/** Test seam: lets tests run the session against a fake network and clock. */
export function setCrawlDepsFactory(factory: (() => CrawlDeps) | null): void {
  depsFactory = factory ?? createDefaultDeps
}

export function isCrawlActive(): boolean {
  const status = engine?.getStatus()
  return status === 'running' || status === 'paused'
}

/** Wraps the crawler's page hook so every fetched page is run through the extraction rules. */
function withExtraction(deps: CrawlDeps): CrawlDeps {
  const inner = deps.onPage
  return {
    ...deps,
    onPage: async (payload) => {
      await inner?.(payload)
      const rules = activeRules ?? useRulesStore.getState().ruleSet
      const { record } = extractFromDocument(payload.doc, payload.url, rules, deps.now())
      if (record === null) return
      pendingRecords.push(record)
      scheduleFlush()
    },
  }
}

function warnBeforeLeaving(event: BeforeUnloadEvent): void {
  event.preventDefault()
}

function setLeaveWarning(active: boolean): void {
  if (typeof window === 'undefined') return
  if (active) window.addEventListener('beforeunload', warnBeforeLeaving)
  else window.removeEventListener('beforeunload', warnBeforeLeaving)
}

function flush(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  if (!engine) return
  const stats = engine.getStats()
  const crawl = useCrawlStore.getState()
  if (pendingPages.length > 0) {
    crawl.addPages(pendingPages.reverse())
    pendingPages = []
  }
  if (pendingLogs.length > 0) {
    crawl.addLogs(pendingLogs.reverse())
    pendingLogs = []
  }
  if (pendingRecords.length > 0) {
    const batch = pendingRecords
    pendingRecords = []
    crawl.addRecords([...batch].reverse())
    // Merge into managed leads (duplicates are folded together there) and chart the running total.
    const leadsStore = useLeadsStore.getState()
    const before = leadsStore.leads.length
    leadsStore.ingest(batch)
    const total = useLeadsStore.getState().leads.length
    if (total !== before) useMetricsStore.getState().pushLeadPoint({ time: Date.now(), leads: total })
  }
  crawl.setSession({ status: stats.status, stats, config: engine.getConfig(), canResume: snapshot !== null && stats.status === 'stopped' })
  useMetricsStore.getState().setMetrics({
    status: stats.status,
    pagesDiscovered: stats.discovered,
    pagesProcessed: stats.processed,
    failedRequests: stats.failed,
    queueSize: stats.queueSize,
    durationMs: stats.durationMs,
    uniqueLeads: useLeadsStore.getState().leads.length,
  })
}

function scheduleFlush(): void {
  if (flushTimer === null) flushTimer = setTimeout(flush, FLUSH_INTERVAL_MS)
}

function handleEvent(event: CrawlEvent): void {
  switch (event.type) {
    case 'page':
      pendingPages.push(event.result)
      scheduleFlush()
      break
    case 'log':
      pendingLogs.push(event.entry)
      useMetricsStore.getState().pushActivity({
        id: event.entry.id,
        timestamp: event.entry.timestamp,
        level: event.entry.level,
        message: event.entry.message,
        ...(event.entry.url !== undefined ? { url: event.entry.url } : {}),
      })
      scheduleFlush()
      break
    case 'status':
      if (event.status === 'stopped' || event.status === 'completed' || event.status === 'failed') {
        stopTicking()
        setLeaveWarning(false)
      }
      scheduleFlush()
      break
    case 'progress':
      scheduleFlush()
      break
  }
}

function startTicking(): void {
  if (tickTimer === null) tickTimer = setInterval(flush, TICK_INTERVAL_MS)
}

function stopTicking(): void {
  if (tickTimer !== null) {
    clearInterval(tickTimer)
    tickTimer = null
  }
}

function attach(next: CrawlEngine): Promise<void> {
  engine = next
  unsubscribe = next.subscribe(handleEvent)
  setLeaveWarning(true)
  startTicking()
  return next.start().then(() => {
    // Engine finished (any terminal status). Capture a snapshot so a stopped crawl can continue.
    if (engine === next && next.getStatus() === 'stopped') {
      const saved = next.snapshot()
      snapshot = saved.queue.length > 0 ? saved : null
    }
    flush()
    finishHistory(next)
  })
}

/** Writes the final statistics, lead counts and log of a finished crawl into its history entry. */
function finishHistory(finished: CrawlEngine): void {
  if (historyId === null || engine !== finished) return
  const status = finished.getStatus()
  if (status !== 'completed' && status !== 'stopped' && status !== 'failed') return
  const { totals } = useLeadsStore.getState()
  const crawl = useCrawlStore.getState()
  useHistoryStore.getState().update(historyId, {
    status,
    ...(crawl.stats ? { stats: crawl.stats } : {}),
    leads: {
      added: Math.max(0, totals.added - historyBaseline.added),
      merged: Math.max(0, totals.merged - historyBaseline.merged),
      skippedSuppressed: Math.max(0, totals.skippedSuppressed - historyBaseline.skippedSuppressed),
    },
    log: crawl.logs,
  })
}

function detach(): void {
  unsubscribe?.()
  unsubscribe = null
  stopTicking()
  setLeaveWarning(false)
  if (flushTimer !== null) clearTimeout(flushTimer)
  flushTimer = null
  pendingPages = []
  pendingLogs = []
  pendingRecords = []
}

/** Validates and starts a crawl. Only one crawl can be active at a time. */
export function startCrawl(config: CrawlConfig): StartResult {
  if (isCrawlActive()) return { ok: false, errors: ['A crawl is already running. Stop it before starting another.'] }
  const result = validateCrawlConfig(config)
  if (!result.ok) return { ok: false, errors: result.errors }

  detach()
  snapshot = null
  activeRules = useRulesStore.getState().ruleSet
  useCrawlStore.getState().clear()
  useMetricsStore.getState().reset()
  useMetricsStore.getState().setMetrics({ ...initialMetrics, status: 'running', uniqueLeads: useLeadsStore.getState().leads.length })
  // Baseline sample so the Lead discovery chart starts from the current total instead of waiting for a second sample.
  useMetricsStore.getState().pushLeadPoint({ time: Date.now(), leads: useLeadsStore.getState().leads.length })
  historyBaseline = { ...useLeadsStore.getState().totals }
  historyId = useHistoryStore.getState().begin({ config: result.config, rulesName: activeRules.name })
  void attach(new CrawlEngine(result.config, withExtraction(depsFactory())))
  flush()
  return { ok: true, warnings: result.warnings }
}

/** Continues a crawl that was stopped, using its saved queue. Pages already fetched are not repeated. */
export function resumeStoppedCrawl(): boolean {
  if (isCrawlActive() || snapshot === null) return false
  const saved = snapshot
  snapshot = null
  detach()
  if (historyId !== null) useHistoryStore.getState().update(historyId, { status: 'running' })
  void attach(new CrawlEngine(saved.config, withExtraction(depsFactory()), saved))
  flush()
  return true
}

export function pauseCrawl(): void {
  engine?.pause()
  flush()
}

export function resumeCrawl(): void {
  engine?.resume()
  flush()
}

export function stopCrawl(): void {
  engine?.stop()
  flush()
}

export function clearCrawlQueue(): number {
  const dropped = engine?.clearQueue() ?? 0
  flush()
  return dropped
}

/** Forgets the finished crawl's on-screen results. Refuses while a crawl is active. */
export function resetCrawlSession(): void {
  if (isCrawlActive()) return
  detach()
  engine = null
  snapshot = null
  activeRules = null
  useCrawlStore.getState().clear()
  useMetricsStore.getState().reset()
  // Leads are managed data and outlive a crawl's on-screen results.
  useMetricsStore.getState().setMetrics({ uniqueLeads: useLeadsStore.getState().leads.length })
}
