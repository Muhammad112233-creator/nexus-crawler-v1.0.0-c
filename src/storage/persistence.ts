import { ingestLeads } from '@/leads/dedupe'
import { validateAll, validateLead, validateSuppression } from '@/leads/validate'
import { MAX_LEADS } from '@/leads/types'
import { MAX_HISTORY_ENTRIES, type HistoryEntry } from '@/history/types'
import { validateHistoryEntry } from '@/history/validate'
import { MAX_SUPPRESSIONS } from '@/leads/suppression'
import type { Lead, Suppression } from '@/leads/types'
import { closeDb, getDb } from '@/storage/db'
import { useHistoryStore } from '@/store/history-store'
import { useCrawlDraftStore } from '@/store/crawl-draft-store'
import { useDiscoveryStore } from '@/store/discovery-store'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useLeadsStore } from '@/store/leads-store'
import { initialPersistence, usePersistenceStore } from '@/store/persistence-store'
import { useRulesStore } from '@/store/rules-store'

/**
 * Keeps leads, the do-not-contact list and crawl history in IndexedDB.
 *
 * The Zustand stores stay the working copy. After every change, only the rows that changed are written
 * (compared by object identity, because stores replace objects instead of editing them), a moment later,
 * and again when the page is hidden. If IndexedDB is missing or refuses (private windows, blocked storage,
 * a full disk), the app keeps working from memory and says so.
 */

const WRITE_DELAY_MS = 250

interface Written {
  leads: Map<string, Lead>
  suppressions: Map<string, Suppression>
  history: Map<string, HistoryEntry>
}

let written: Written = { leads: new Map(), suppressions: new Map(), history: new Map() }
let timer: ReturnType<typeof setTimeout> | null = null
let chain: Promise<void> = Promise.resolve()
let unsubscribes: Array<() => void> = []
let started: Promise<void> | null = null
let enabled = false

const status = () => usePersistenceStore.getState()

function friendly(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  const detail = error instanceof Error ? error.message : String(error)
  if (name === 'QuotaExceededError' || /quota/i.test(detail)) {
    return 'The browser has no storage space left for this site. Export your leads, delete data you no longer need, then try again.'
  }
  if (name === 'SecurityError' || name === 'InvalidStateError' || /not allowed|denied|blocked/i.test(detail)) {
    return 'The browser refused to open its local database. This happens in some private windows and when site data is blocked.'
  }
  return `The local database reported: ${detail}`
}

const toMap = <T extends { id: string }>(items: readonly T[]): Map<string, T> => new Map(items.map((item) => [item.id, item]))

function diff<T extends { id: string }>(current: readonly T[], previous: Map<string, T>): { put: T[]; remove: string[] } {
  const put = current.filter((item) => previous.get(item.id) !== item)
  const ids = new Set(current.map((item) => item.id))
  const remove = [...previous.keys()].filter((id) => !ids.has(id))
  return { put, remove }
}

function isDirty(): boolean {
  const { leads, suppressions } = useLeadsStore.getState()
  const { entries } = useHistoryStore.getState()
  const l = diff(leads, written.leads)
  const s = diff(suppressions, written.suppressions)
  const h = diff(entries, written.history)
  return l.put.length + l.remove.length + s.put.length + s.remove.length + h.put.length + h.remove.length > 0
}

/** Writes every change not yet saved. Runs one at a time. Never throws; failures are shown in the status. */
export function flushNow(): Promise<void> {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
  chain = chain.then(async () => {
    if (!enabled) return
    const leads = diff(useLeadsStore.getState().leads, written.leads)
    const suppressions = diff(useLeadsStore.getState().suppressions, written.suppressions)
    const history = diff(useHistoryStore.getState().entries, written.history)
    if (leads.put.length + leads.remove.length + suppressions.put.length + suppressions.remove.length + history.put.length + history.remove.length === 0) {
      status().set({ dirty: false })
      return
    }
    const snapshot = {
      leads: toMap(useLeadsStore.getState().leads),
      suppressions: toMap(useLeadsStore.getState().suppressions),
      history: toMap(useHistoryStore.getState().entries),
    }
    try {
      const db = getDb()
      await db.transaction('rw', db.leads, db.suppressions, db.history, async () => {
        if (leads.remove.length > 0) await db.leads.bulkDelete(leads.remove)
        if (leads.put.length > 0) await db.leads.bulkPut(leads.put)
        if (suppressions.remove.length > 0) await db.suppressions.bulkDelete(suppressions.remove)
        if (suppressions.put.length > 0) await db.suppressions.bulkPut(suppressions.put)
        if (history.remove.length > 0) await db.history.bulkDelete(history.remove)
        if (history.put.length > 0) await db.history.bulkPut(history.put)
      })
      written = snapshot
      status().set({ state: 'ready', message: null, lastSavedAt: Date.now(), dirty: isDirty() })
    } catch (error) {
      status().set({ state: 'error', message: friendly(error), dirty: true })
    }
  })
  return chain
}

function schedule(): void {
  if (!enabled) return
  status().set({ dirty: true })
  if (timer !== null) clearTimeout(timer)
  timer = setTimeout(() => void flushNow(), WRITE_DELAY_MS)
}

function onHidden(): void {
  if (document.visibilityState === 'hidden') void flushNow()
}

/** Loads saved data into the stores, then starts saving. Safe to call more than once. */
export function startPersistence(): Promise<void> {
  started ??= begin()
  return started
}

async function begin(): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    status().set({ state: 'unavailable', message: 'This browser has no IndexedDB, so nothing can be saved.' })
    return
  }
  status().set({ state: 'loading', message: null })
  try {
    const db = getDb()
    await db.open()
    const [rawLeads, rawSuppressions, rawHistory] = await Promise.all([db.leads.toArray(), db.suppressions.toArray(), db.history.toArray()])
    const leads = validateAll(rawLeads, (item) => validateLead(item), MAX_LEADS)
    const suppressions = validateAll(rawSuppressions, (item) => validateSuppression(item), MAX_SUPPRESSIONS)
    const history = validateAll(rawHistory, validateHistoryEntry, MAX_HISTORY_ENTRIES)

    // Anything already in memory (a crawl that started before loading finished) is merged in, not lost.
    const { keywords, callingCode } = useLeadSettingsStore.getState()
    const live = useLeadsStore.getState()
    const mergedSuppressions = [...suppressions.items, ...live.suppressions.filter((s) => !suppressions.items.some((k) => k.id === s.id))]
    const mergedLeads =
      live.leads.length === 0 ? leads.items : ingestLeads(leads.items, live.leads, { keywords, callingCode, suppressions: mergedSuppressions }).leads
    useLeadsStore.setState({ leads: mergedLeads, suppressions: mergedSuppressions })
    const liveHistory = useHistoryStore.getState().entries
    useHistoryStore.setState({ entries: [...liveHistory, ...history.items.filter((h) => !liveHistory.some((e) => e.id === h.id))].sort((a, b) => b.startedAt - a.startedAt) })

    // A crawl whose tab was closed never got to say how it ended.
    const interrupted = useHistoryStore.getState().entries.filter((entry) => entry.status === 'running' && !liveHistory.some((e) => e.id === entry.id)).length
    if (interrupted > 0) {
      const liveIds = new Set(liveHistory.map((entry) => entry.id))
      useHistoryStore.setState((state) => ({
        entries: state.entries.map((entry) => (entry.status === 'running' && !liveIds.has(entry.id) ? { ...entry, status: 'interrupted' as const } : entry)),
      }))
    }

    // What the database holds now (not what the stores hold), so differences are written by the first flush.
    written = { leads: toMap(leads.items), suppressions: toMap(suppressions.items), history: toMap(history.items) }
    enabled = true
    unsubscribes = [
      useLeadsStore.subscribe((state, previous) => {
        if (state.leads !== previous.leads || state.suppressions !== previous.suppressions) schedule()
      }),
      useHistoryStore.subscribe((state, previous) => {
        if (state.entries !== previous.entries) schedule()
      }),
    ]
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', onHidden)
    status().set({
      state: 'ready',
      message: null,
      loaded: { leads: leads.items.length, suppressions: suppressions.items.length, history: history.items.length, unreadable: leads.rejected + suppressions.rejected + history.rejected, interrupted },
    })
    if (isDirty()) schedule()
  } catch (error) {
    enabled = false
    const message = friendly(error)
    status().set({ state: /refused|private|blocked/i.test(message) ? 'unavailable' : 'error', message })
  }
}

/** Stops saving (does not delete anything). Used by tests and when the database is replaced. */
export function stopPersistence(): void {
  enabled = false
  if (timer !== null) clearTimeout(timer)
  timer = null
  for (const off of unsubscribes) off()
  unsubscribes = []
  document.removeEventListener('visibilitychange', onHidden)
  window.removeEventListener('pagehide', onHidden)
  written = { leads: new Map(), suppressions: new Map(), history: new Map() }
  chain = Promise.resolve()
  started = null
  closeDb()
  usePersistenceStore.setState({ ...initialPersistence })
}

/** Retries after an error. */
export function retrySaving(): Promise<void> {
  return flushNow()
}

export interface StorageInfo {
  usageBytes: number | null
  quotaBytes: number | null
  persisted: boolean | null
}

/** How much space this site uses, if the browser says. */
export async function getStorageInfo(): Promise<StorageInfo> {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage
  if (!storage) return { usageBytes: null, quotaBytes: null, persisted: null }
  const [estimate, persisted] = await Promise.all([
    storage.estimate?.().catch(() => undefined),
    storage.persisted?.().catch(() => undefined),
  ])
  return { usageBytes: estimate?.usage ?? null, quotaBytes: estimate?.quota ?? null, persisted: persisted ?? null }
}

/** Asks the browser not to evict this site's data when space runs low. The browser may say no. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}

/** Removes every saved lead, suppression and history entry from memory and from IndexedDB. */
export async function deleteStoredData(kind: 'leads' | 'history' | 'all'): Promise<void> {
  if (kind === 'leads' || kind === 'all') {
    useLeadsStore.getState().clearAll()
    useLeadsStore.getState().clearSuppressions()
  }
  if (kind === 'history' || kind === 'all') useHistoryStore.getState().clear()
  if (!enabled) return
  await flushNow()
  // Rows that were damaged or from another version were skipped on load, so the diff above never knew about
  // them. Deleting means deleting: empty the whole table, not only the rows this session saw.
  chain = chain.then(async () => {
    try {
      const db = getDb()
      await db.transaction('rw', db.leads, db.suppressions, db.history, async () => {
        if (kind === 'leads' || kind === 'all') {
          await db.leads.clear()
          await db.suppressions.clear()
        }
        if (kind === 'history' || kind === 'all') await db.history.clear()
      })
      if (kind === 'leads' || kind === 'all') {
        written.leads = new Map()
        written.suppressions = new Map()
      }
      if (kind === 'history' || kind === 'all') written.history = new Map()
    } catch (error) {
      status().set({ state: 'error', message: friendly(error), dirty: true })
    }
  })
  await chain
}

/**
 * Deletes everything this app keeps in the browser: leads, the do-not-contact list, crawl history,
 * extraction rules, keywords, the saved New Crawl form and interface settings.
 */
export async function deleteAllLocalData(): Promise<void> {
  await deleteStoredData('all')
  useRulesStore.getState().reset()
  useLeadSettingsStore.getState().reset()
  useCrawlDraftStore.getState().reset()
  useDiscoveryStore.getState().reset()
  try {
    for (const key of Object.keys(window.localStorage)) if (key.startsWith('nexus:')) window.localStorage.removeItem(key)
  } catch {
    // localStorage can be blocked; there is nothing to delete then.
  }
}
