import { create } from 'zustand'
import type { ExtractedRecord } from '@/extraction/types'
import type { CrawlLogEntry, CrawlStats, CrawlStatus, PageResult, ResolvedCrawlConfig } from '@/crawler/types'

/** Upper bounds keep a long crawl from growing the UI state without limit. */
export const MAX_PAGE_RESULTS = 500
export const MAX_LOG_ENTRIES = 500
export const MAX_RECORDS = 2000

export interface CrawlSessionState {
  status: CrawlStatus
  config: ResolvedCrawlConfig | null
  stats: CrawlStats | null
  /** Newest first. */
  pages: PageResult[]
  /** Newest first. */
  logs: CrawlLogEntry[]
  /** Candidate leads extracted from fetched pages, newest first. In memory until Stage 6 adds storage. */
  records: ExtractedRecord[]
  /** True when a stopped crawl can be continued from its saved queue. */
  canResume: boolean
  setSession: (patch: Partial<Pick<CrawlSessionState, 'status' | 'config' | 'stats' | 'canResume'>>) => void
  addPages: (pages: PageResult[]) => void
  addLogs: (logs: CrawlLogEntry[]) => void
  addRecords: (records: ExtractedRecord[]) => void
  clear: () => void
}

export const initialCrawlSession = {
  status: 'idle' as CrawlStatus,
  config: null,
  stats: null,
  pages: [] as PageResult[],
  logs: [] as CrawlLogEntry[],
  records: [] as ExtractedRecord[],
  canResume: false,
}

/** Live state of the current crawl, written only by the crawl session manager. In memory on purpose. */
export const useCrawlStore = create<CrawlSessionState>()((set) => ({
  ...initialCrawlSession,
  setSession: (patch) => set(patch),
  addPages: (pages) => set((state) => ({ pages: [...pages, ...state.pages].slice(0, MAX_PAGE_RESULTS) })),
  addLogs: (logs) => set((state) => ({ logs: [...logs, ...state.logs].slice(0, MAX_LOG_ENTRIES) })),
  addRecords: (records) => set((state) => ({ records: [...records, ...state.records].slice(0, MAX_RECORDS) })),
  clear: () => set({ ...initialCrawlSession }),
}))
