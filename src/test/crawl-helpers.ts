import { DEFAULT_CRAWL_SETTINGS, resolveCrawlConfig } from '@/crawler/config'
import { CrawlEngine } from '@/crawler/engine'
import { createAbortError } from '@/crawler/deps'
import type { CrawlConfig, CrawlDeps, CrawlEvent, CrawlLogEntry, CrawlSummary, PageResult } from '@/crawler/types'
import { createMockSite, type MockSite } from '@/test/mock-site'

/** A clock that only moves when something sleeps, so rate-limit tests run instantly. */
export function createVirtualClock(start = 1_000_000) {
  let time = start
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms
    },
    sleep: (ms: number, signal?: AbortSignal): Promise<void> => {
      if (signal?.aborted) return Promise.reject(createAbortError())
      time += Math.max(0, ms)
      return Promise.resolve()
    },
  }
}

export interface Harness {
  site: MockSite
  engine: CrawlEngine
  clock: ReturnType<typeof createVirtualClock>
  events: CrawlEvent[]
  pages: PageResult[]
  logs: CrawlLogEntry[]
  /** Virtual time of every request, in order. */
  requestTimes: Array<{ url: string; at: number }>
  run: () => Promise<CrawlSummary>
}

interface HarnessOptions {
  site?: MockSite
  onPage?: CrawlDeps['onPage']
  fetchWrapper?: (inner: CrawlDeps['fetch']) => CrawlDeps['fetch']
}

export function createHarness(configOverrides: Partial<CrawlConfig> = {}, options: HarnessOptions = {}): Harness {
  const site = options.site ?? createMockSite()
  const clock = createVirtualClock()
  const requestTimes: Harness['requestTimes'] = []
  const timed: CrawlDeps['fetch'] = (input, init) => {
    requestTimes.push({ url: input, at: clock.now() })
    return site.fetch(input, init)
  }
  const deps: CrawlDeps = {
    fetch: options.fetchWrapper ? options.fetchWrapper(timed) : timed,
    now: clock.now,
    sleep: clock.sleep,
    ...(options.onPage ? { onPage: options.onPage } : {}),
  }
  const config = resolveCrawlConfig({
    seedUrls: ['http://localhost:4400/'],
    additionalOrigins: [],
    maxDepth: 2,
    maxPages: 50,
    requestDelayMs: 0,
    timeoutMs: 2000,
    maxResponseBytes: 2 * 1024 * 1024,
    concurrencyPerOrigin: 1,
    respectRobots: true,
    maxRetries: 0,
    maxQueueSize: 5000,
    authorization: { confirmed: true, basis: 'owner', confirmedAt: 1 },
    ...configOverrides,
  })
  const engine = new CrawlEngine(config, deps)
  const events: CrawlEvent[] = []
  const pages: PageResult[] = []
  const logs: CrawlLogEntry[] = []
  engine.subscribe((event) => {
    events.push(event)
    if (event.type === 'page') pages.push(event.result)
    if (event.type === 'log') logs.push(event.entry)
  })
  return { site, engine, clock, events, pages, logs, requestTimes, run: () => engine.start() }
}

export const pathsOf = (urls: string[]): string[] => urls.map((url) => url.replace('http://localhost:4400', ''))

export const fetchedPaths = (harness: Harness): string[] =>
  pathsOf(harness.pages.filter((page) => page.outcome === 'ok').map((page) => page.url)).sort()

/** Waits for real timers/microtasks; used by pause and stop tests. */
export const tick = (ms = 15): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export function makeConfig(overrides: Partial<CrawlConfig> = {}): CrawlConfig {
  return {
    ...DEFAULT_CRAWL_SETTINGS,
    seedUrls: ['http://localhost:4400/'],
    requestDelayMs: 0,
    authorization: { confirmed: true, basis: 'owner', confirmedAt: 1 },
    ...overrides,
  }
}
