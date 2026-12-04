import { cleanText } from '@/extraction/normalize'
import { normalizeWebUrl } from '@/extraction/normalize'
import { MAX_HISTORY_LOG_LINES, type HistoryEntry, type HistoryLogLine, type HistoryStatus } from '@/history/types'
import type { AuthorizationBasis } from '@/crawler/types'

const STATUSES: readonly HistoryStatus[] = ['running', 'completed', 'stopped', 'failed', 'interrupted']
const BASES: readonly AuthorizationBasis[] = ['owner', 'written-permission', 'terms-reviewed']

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const num = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback
const time = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 8.64e15 ? Math.floor(value) : null)

function urls(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const item of value.slice(0, max * 2)) {
    const url = typeof item === 'string' ? normalizeWebUrl(item) : null
    if (url !== null) out.push(url)
    if (out.length >= max) break
  }
  return out
}

/** Rebuilds a history entry from untrusted data (IndexedDB or an imported file), or returns null. */
export function validateHistoryEntry(raw: unknown): HistoryEntry | null {
  if (!isObject(raw)) return null
  const id = typeof raw.id === 'string' && /^[\w:.-]{1,120}$/.test(raw.id) ? raw.id : null
  const startedAt = time(raw.startedAt)
  if (id === null || startedAt === null) return null
  const seedUrls = urls(raw.seedUrls, 50)
  if (seedUrls.length === 0) return null

  const settings = isObject(raw.settings) ? raw.settings : {}
  const stats = isObject(raw.stats) ? raw.stats : {}
  const leads = isObject(raw.leads) ? raw.leads : {}
  const status = typeof raw.status === 'string' && (STATUSES as readonly string[]).includes(raw.status) ? (raw.status as HistoryStatus) : 'interrupted'
  const log: HistoryLogLine[] = []
  if (Array.isArray(raw.log)) {
    for (const line of raw.log.slice(0, MAX_HISTORY_LOG_LINES)) {
      if (!isObject(line) || typeof line.message !== 'string') continue
      const url = typeof line.url === 'string' ? normalizeWebUrl(line.url) : null
      log.push({
        at: time(line.at) ?? startedAt,
        level: line.level === 'success' || line.level === 'warning' || line.level === 'error' ? line.level : 'info',
        message: cleanText(line.message, 300),
        ...(url !== null ? { url } : {}),
      })
    }
  }

  return {
    id,
    startedAt,
    finishedAt: time(raw.finishedAt),
    status,
    seedUrls,
    additionalOrigins: urls(raw.additionalOrigins, 50),
    settings: {
      maxDepth: num(settings.maxDepth, 0, 20, 2),
      maxPages: num(settings.maxPages, 1, 100000, 50),
      requestDelayMs: num(settings.requestDelayMs, 0, 600000, 1000),
      timeoutMs: num(settings.timeoutMs, 1, 600000, 10000),
      maxResponseBytes: num(settings.maxResponseBytes, 1, 1e9, 2 * 1024 * 1024),
      concurrencyPerOrigin: num(settings.concurrencyPerOrigin, 1, 20, 1),
      respectRobots: settings.respectRobots !== false,
      maxRetries: num(settings.maxRetries, 0, 10, 0),
    },
    authorizationBasis: typeof raw.authorizationBasis === 'string' && (BASES as readonly string[]).includes(raw.authorizationBasis) ? (raw.authorizationBasis as AuthorizationBasis) : 'terms-reviewed',
    stats: {
      discovered: num(stats.discovered, 0, 1e9, 0),
      processed: num(stats.processed, 0, 1e9, 0),
      succeeded: num(stats.succeeded, 0, 1e9, 0),
      failed: num(stats.failed, 0, 1e9, 0),
      skipped: num(stats.skipped, 0, 1e9, 0),
      bytes: num(stats.bytes, 0, 1e13, 0),
      durationMs: num(stats.durationMs, 0, 1e10, 0),
    },
    leads: {
      added: num(leads.added, 0, 1e9, 0),
      merged: num(leads.merged, 0, 1e9, 0),
      skippedSuppressed: num(leads.skippedSuppressed, 0, 1e9, 0),
    },
    rulesName: typeof raw.rulesName === 'string' ? cleanText(raw.rulesName, 100) : '',
    log,
  }
}
