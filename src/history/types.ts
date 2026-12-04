import type { AuthorizationBasis } from '@/crawler/types'

export const MAX_HISTORY_ENTRIES = 200
export const MAX_HISTORY_LOG_LINES = 200

export type HistoryStatus = 'running' | 'completed' | 'stopped' | 'failed' | 'interrupted'

export interface HistoryLogLine {
  at: number
  level: 'info' | 'success' | 'warning' | 'error'
  message: string
  url?: string
}

/**
 * A record of one crawl: what was asked, what happened and how many leads it contributed.
 * Page contents are never stored here, only counts, settings and a short log.
 */
export interface HistoryEntry {
  id: string
  startedAt: number
  /** Null while running, or when the tab was closed mid-crawl ("interrupted"). */
  finishedAt: number | null
  status: HistoryStatus
  seedUrls: string[]
  additionalOrigins: string[]
  settings: {
    maxDepth: number
    maxPages: number
    requestDelayMs: number
    timeoutMs: number
    maxResponseBytes: number
    concurrencyPerOrigin: number
    respectRobots: boolean
    maxRetries: number
  }
  /** Why the person said they were allowed to crawl. The notes they typed are not kept. */
  authorizationBasis: AuthorizationBasis
  stats: { discovered: number; processed: number; succeeded: number; failed: number; skipped: number; bytes: number; durationMs: number }
  leads: { added: number; merged: number; skippedSuppressed: number }
  /** Name of the extraction rule set used. */
  rulesName: string
  log: HistoryLogLine[]
}
