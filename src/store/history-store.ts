import { create } from 'zustand'
import type { CrawlLogEntry, CrawlStats, ResolvedCrawlConfig } from '@/crawler/types'
import { MAX_HISTORY_ENTRIES, MAX_HISTORY_LOG_LINES, type HistoryEntry, type HistoryStatus } from '@/history/types'
import { cleanText } from '@/extraction/normalize'

let counter = 0
const newId = (): string => {
  counter += 1
  return `crawl-${Date.now().toString(36)}-${counter}`
}

export interface BeginInput {
  config: ResolvedCrawlConfig
  rulesName: string
  now?: number
}

interface HistoryState {
  /** Newest first. */
  entries: HistoryEntry[]
  begin: (input: BeginInput) => string
  /** Updates a running entry. Terminal statuses set finishedAt. */
  update: (
    id: string,
    patch: { status?: HistoryStatus; stats?: CrawlStats; leads?: Partial<HistoryEntry['leads']>; log?: readonly CrawlLogEntry[]; now?: number },
  ) => void
  remove: (id: string) => void
  /** Adds entries from an import. Ids that already exist are skipped. */
  addMany: (entries: readonly HistoryEntry[]) => number
  clear: () => void
}

const TERMINAL: readonly HistoryStatus[] = ['completed', 'stopped', 'failed', 'interrupted']

function toLogLines(logs: readonly CrawlLogEntry[]): HistoryEntry['log'] {
  // Engine logs arrive newest first in the UI store; keep them in time order, newest last.
  return [...logs]
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(-MAX_HISTORY_LOG_LINES)
    .map((entry) => ({
      at: entry.timestamp,
      level: entry.level,
      message: cleanText(entry.message, 300),
      ...(entry.url !== undefined ? { url: entry.url } : {}),
    }))
}

export const useHistoryStore = create<HistoryState>()((set, get) => ({
  entries: [],

  begin: ({ config, rulesName, now = Date.now() }) => {
    const id = newId()
    const entry: HistoryEntry = {
      id,
      startedAt: now,
      finishedAt: null,
      status: 'running',
      seedUrls: [...config.seeds],
      additionalOrigins: [...config.additionalOrigins],
      settings: {
        maxDepth: config.maxDepth,
        maxPages: config.maxPages,
        requestDelayMs: config.requestDelayMs,
        timeoutMs: config.timeoutMs,
        maxResponseBytes: config.maxResponseBytes,
        concurrencyPerOrigin: config.concurrencyPerOrigin,
        respectRobots: config.respectRobots,
        maxRetries: config.maxRetries,
      },
      authorizationBasis: config.authorization.basis,
      stats: { discovered: 0, processed: 0, succeeded: 0, failed: 0, skipped: 0, bytes: 0, durationMs: 0 },
      leads: { added: 0, merged: 0, skippedSuppressed: 0 },
      rulesName: cleanText(rulesName, 100),
      log: [],
    }
    set((state) => ({ entries: [entry, ...state.entries].slice(0, MAX_HISTORY_ENTRIES) }))
    return id
  },

  update: (id, patch) => {
    if (!get().entries.some((entry) => entry.id === id)) return
    set((state) => ({
      entries: state.entries.map((entry) => {
        if (entry.id !== id) return entry
        const status = patch.status ?? entry.status
        return {
          ...entry,
          status,
          finishedAt: TERMINAL.includes(status) ? (patch.now ?? Date.now()) : status === 'running' ? null : entry.finishedAt,
          stats: patch.stats
            ? {
                discovered: patch.stats.discovered,
                processed: patch.stats.processed,
                succeeded: patch.stats.succeeded,
                failed: patch.stats.failed,
                skipped: patch.stats.skipped,
                bytes: patch.stats.bytes,
                durationMs: patch.stats.durationMs,
              }
            : entry.stats,
          leads: { ...entry.leads, ...patch.leads },
          log: patch.log ? toLogLines(patch.log) : entry.log,
        }
      }),
    }))
  },

  remove: (id) => set((state) => ({ entries: state.entries.filter((entry) => entry.id !== id) })),

  addMany: (incoming) => {
    const known = new Set(get().entries.map((entry) => entry.id))
    const fresh = incoming.filter((entry) => {
      if (known.has(entry.id)) return false
      known.add(entry.id)
      return true
    })
    if (fresh.length === 0) return 0
    set((state) => ({ entries: [...state.entries, ...fresh].sort((a, b) => b.startedAt - a.startedAt).slice(0, MAX_HISTORY_ENTRIES) }))
    return fresh.length
  },

  clear: () => set({ entries: [] }),
}))
