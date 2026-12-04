import { create } from 'zustand'
import type { CrawlStatus } from '@/crawler/types'

export type { CrawlStatus }

export interface CrawlMetrics {
  status: CrawlStatus
  pagesDiscovered: number
  pagesProcessed: number
  uniqueLeads: number
  failedRequests: number
  queueSize: number
  durationMs: number
}

export type ActivityLevel = 'info' | 'success' | 'warning' | 'error'

export interface ActivityEntry {
  id: string
  /** Epoch milliseconds. */
  timestamp: number
  level: ActivityLevel
  message: string
  url?: string
}

export interface LeadPoint {
  /** Epoch milliseconds. */
  time: number
  /** Cumulative unique leads at that time. */
  leads: number
}

/** Upper bounds keep the live feed and chart cheap no matter how long a crawl runs. */
export const MAX_ACTIVITY_ENTRIES = 200
export const MAX_LEAD_POINTS = 500

export const initialMetrics: CrawlMetrics = {
  status: 'idle',
  pagesDiscovered: 0,
  pagesProcessed: 0,
  uniqueLeads: 0,
  failedRequests: 0,
  queueSize: 0,
  durationMs: 0,
}

interface MetricsState {
  metrics: CrawlMetrics
  /** Newest entry first. */
  activity: ActivityEntry[]
  leadTimeline: LeadPoint[]
  setMetrics: (patch: Partial<CrawlMetrics>) => void
  pushActivity: (entry: ActivityEntry) => void
  pushLeadPoint: (point: LeadPoint) => void
  reset: () => void
}

/**
 * Live crawl state shown on the Dashboard and Live Crawler pages.
 * Intentionally in memory only: the crawler engine (Stage 3) writes here while a crawl
 * runs, and durable history goes to IndexedDB (Stage 6). UI animation never writes back.
 */
export const useMetricsStore = create<MetricsState>()((set) => ({
  metrics: initialMetrics,
  activity: [],
  leadTimeline: [],
  setMetrics: (patch) => set((state) => ({ metrics: { ...state.metrics, ...patch } })),
  pushActivity: (entry) =>
    set((state) => ({ activity: [entry, ...state.activity].slice(0, MAX_ACTIVITY_ENTRIES) })),
  pushLeadPoint: (point) =>
    set((state) => ({ leadTimeline: [...state.leadTimeline, point].slice(-MAX_LEAD_POINTS) })),
  reset: () => set({ metrics: initialMetrics, activity: [], leadTimeline: [] }),
}))
