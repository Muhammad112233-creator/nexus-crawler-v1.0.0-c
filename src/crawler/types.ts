/** Shared types for the crawler engine. This module has no runtime dependencies. */

export type CrawlStatus = 'idle' | 'running' | 'paused' | 'stopped' | 'completed' | 'failed'

export const TERMINAL_STATUSES: readonly CrawlStatus[] = ['stopped', 'completed', 'failed']

/** Why the user is allowed to crawl the target. Recorded with the crawl for transparency. */
export type AuthorizationBasis = 'owner' | 'written-permission' | 'terms-reviewed'

export interface CrawlAuthorization {
  /** The user explicitly confirmed they are authorized. A crawl cannot start without it. */
  confirmed: boolean
  basis: AuthorizationBasis
  /** Epoch milliseconds when the user confirmed. */
  confirmedAt: number
  notes?: string
}

export interface CrawlConfig {
  /** Absolute http(s) URLs to start from. Their origins are crawlable automatically. */
  seedUrls: string[]
  /** Extra origins the user explicitly allows (must send permissive CORS headers). */
  additionalOrigins: string[]
  /** Seeds are depth 0. Links found on a page at maxDepth are not followed. */
  maxDepth: number
  /** Maximum number of page requests (robots.txt requests are not counted). */
  maxPages: number
  /** Minimum pause between requests to the same origin, in milliseconds. */
  requestDelayMs: number
  /** Abort a request (including reading its body) after this long. */
  timeoutMs: number
  /** Abort a response once it exceeds this many bytes. */
  maxResponseBytes: number
  /** Simultaneous requests per origin. Defaults to 1. */
  concurrencyPerOrigin: number
  /** Honour robots.txt. Can only be disabled for owned or explicitly permitted sites. */
  respectRobots: boolean
  /** Extra attempts for timeouts, network errors and 429/502/503/504. */
  maxRetries: number
  /** Links beyond this many waiting URLs are dropped (and logged once). */
  maxQueueSize: number
  authorization: CrawlAuthorization
}

/** Config after validation: seeds are normalized and the allowed origins are resolved. */
export interface ResolvedCrawlConfig extends CrawlConfig {
  seeds: string[]
  allowedOrigins: string[]
}

export type PageOutcome =
  | 'ok'
  | 'http_error'
  | 'timeout'
  | 'network_or_cors'
  | 'redirect_blocked'
  | 'too_large'
  | 'unsupported_content'
  | 'robots_disallowed'
  | 'aborted'
  | 'parse_error'

export interface PageResult {
  url: string
  depth: number
  outcome: PageOutcome
  /** HTTP status, or null when no response was received. */
  status: number | null
  contentType: string | null
  bytes: number
  durationMs: number
  title: string | null
  linksFound: number
  linksQueued: number
  /** The page this URL was first found on, or null for a seed. Lets the dashboard draw the discovery tree. */
  foundOn: string | null
  attempts: number
  error?: string
  /** Epoch milliseconds. */
  timestamp: number
}

export type LogLevel = 'info' | 'success' | 'warning' | 'error'

export interface CrawlLogEntry {
  id: string
  timestamp: number
  level: LogLevel
  message: string
  url?: string
  status?: number
}

export type CrawlActivity = 'idle' | 'checking-robots' | 'fetching' | 'waiting' | 'paused' | 'finished'

export interface CrawlStats {
  status: CrawlStatus
  activity: CrawlActivity
  /** Unique URLs accepted into the queue, including seeds. */
  discovered: number
  /** Page requests finished, successful or not. */
  processed: number
  succeeded: number
  failed: number
  /** URLs not fetched because of robots.txt, a halted origin or a cleared queue. */
  skipped: number
  queueSize: number
  inflight: number
  durationMs: number
  bytes: number
  currentUrl: string | null
  /** Count per HTTP status ("200", "404") or per outcome ("timeout") when there was no status. */
  statusCounts: Record<string, number>
  /** Origins that were stopped early, with the reason. */
  haltedOrigins: Record<string, string>
}

export type CrawlEvent =
  | { type: 'status'; status: CrawlStatus }
  | { type: 'page'; result: PageResult }
  | { type: 'log'; entry: CrawlLogEntry }
  | { type: 'progress' }

export type CrawlListener = (event: CrawlEvent) => void

export interface CrawlSummary {
  status: CrawlStatus
  stats: CrawlStats
}

/** Everything handed to the Stage 4 extraction hook. `doc` is an inert DOMParser document. */
export interface PageHookPayload {
  url: string
  depth: number
  status: number
  html: string
  doc: Document
}

/** Side effects are injected so the engine can be tested without network or real time. */
export interface CrawlDeps {
  fetch: (input: string, init: RequestInit) => Promise<Response>
  now: () => number
  /** Resolves after `ms`, or rejects with an AbortError when the signal aborts. */
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>
  /** Called for every successfully fetched and parsed HTML page. Errors are caught and logged. */
  onPage?: (payload: PageHookPayload) => void | Promise<void>
}

export interface QueueItem {
  url: string
  depth: number
  from: string | null
}

export interface CrawlSnapshot {
  version: 1
  createdAt: number
  config: ResolvedCrawlConfig
  queue: QueueItem[]
  visited: string[]
  counters: {
    discovered: number
    processed: number
    succeeded: number
    failed: number
    skipped: number
    bytes: number
  }
  statusCounts: Record<string, number>
}
