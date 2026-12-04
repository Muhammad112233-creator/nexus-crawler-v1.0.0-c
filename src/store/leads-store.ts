import { create } from 'zustand'
import type { ExtractedRecord } from '@/extraction/types'
import { EMPTY_INGEST_STATS, finalizeLead, ingestLeads, ingestRecords, mergeLeads, type IngestStats } from '@/leads/dedupe'
import { findSuppression, MAX_SUPPRESSIONS, normalizeSuppressionValue, suppressionsFor } from '@/leads/suppression'
import {
  MAX_NOTE_LENGTH,
  type Lead,
  type ReviewStatus,
  type Suppression,
  type SuppressionKind,
} from '@/leads/types'
import { cleanText } from '@/extraction/normalize'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useMetricsStore } from '@/store/metrics-store'

/**
 * Managed leads and the do-not-contact list. In memory until Stage 6 adds IndexedDB, so a page reload
 * clears them; every screen that shows them says so.
 */

let suppressionCounter = 0
const newSuppressionId = (): string => {
  suppressionCounter += 1
  return `sup-${Date.now().toString(36)}-${suppressionCounter}`
}

export interface SuppressOutcome {
  leads: number
  entries: number
  /** Leads that had no email, phone, social profile or declared website to remember. */
  withoutIdentifiers: number
}

interface LeadsState {
  leads: Lead[]
  suppressions: Suppression[]
  /** Result of the most recent ingest, for the status line. */
  lastIngest: IngestStats
  /** Running totals since the leads were last cleared. */
  totals: IngestStats
  ingest: (records: readonly ExtractedRecord[]) => IngestStats
  /** Adds leads that already exist as leads (an import). Duplicates are merged, suppressed ones skipped. */
  importLeads: (leads: readonly Lead[]) => IngestStats
  /** Adds do-not-contact entries from an import. Returns how many were new. */
  importSuppressions: (entries: readonly Suppression[]) => number
  setReview: (ids: readonly string[], review: ReviewStatus) => void
  /** true = confirmed by the person; false = back to the automatic status. */
  setVerified: (ids: readonly string[], verified: boolean) => void
  setNotes: (id: string, patch: { notes?: string; consentNote?: string }) => void
  deleteLeads: (ids: readonly string[]) => number
  /** Merges the chosen leads into the oldest. Returns the merged lead, or null with fewer than two. */
  mergeSelected: (ids: readonly string[]) => Lead | null
  suppressLeads: (ids: readonly string[], reason: string) => SuppressOutcome
  addSuppression: (kind: SuppressionKind, value: string, reason: string) => { ok: boolean; removedLeads: number }
  removeSuppression: (id: string) => void
  clearSuppressions: () => void
  clearAll: () => void
  rescore: () => void
}

const initial = { leads: [] as Lead[], suppressions: [] as Suppression[], lastIngest: EMPTY_INGEST_STATS, totals: EMPTY_INGEST_STATS }

const sumStats = (a: IngestStats, b: IngestStats): IngestStats => ({
  added: a.added + b.added,
  merged: a.merged + b.merged,
  skippedSuppressed: a.skippedSuppressed + b.skippedSuppressed,
  skippedFull: a.skippedFull + b.skippedFull,
  flaggedPossibleDuplicates: a.flaggedPossibleDuplicates + b.flaggedPossibleDuplicates,
})

/** Removes ids from every lead's possible-duplicate list. */
const withoutRefs = (leads: Lead[], gone: ReadonlySet<string>): Lead[] =>
  leads.map((lead) => (lead.possibleDuplicates.some((id) => gone.has(id)) ? { ...lead, possibleDuplicates: lead.possibleDuplicates.filter((id) => !gone.has(id)) } : lead))

const settings = () => useLeadSettingsStore.getState()

export const useLeadsStore = create<LeadsState>()((set, get) => ({
  ...initial,

  ingest: (records) => {
    if (records.length === 0) return EMPTY_INGEST_STATS
    const { keywords, callingCode } = settings()
    const { leads, stats } = ingestRecords(get().leads, records, { keywords, callingCode, suppressions: get().suppressions })
    set((state) => ({ leads, lastIngest: stats, totals: sumStats(state.totals, stats) }))
    return stats
  },

  importLeads: (incoming) => {
    if (incoming.length === 0) return EMPTY_INGEST_STATS
    const { keywords, callingCode } = settings()
    // Imported scores are recomputed with the current keywords, so every lead is scored the same way.
    const rescored = incoming.map((lead) => finalizeLead(lead, keywords))
    const { leads, stats } = ingestLeads(get().leads, rescored, { keywords, callingCode, suppressions: get().suppressions })
    set((state) => ({ leads, lastIngest: stats, totals: sumStats(state.totals, stats) }))
    return stats
  },

  importSuppressions: (entries) => {
    const existing = new Set(get().suppressions.map((entry) => `${entry.kind}|${entry.value}`))
    const ids = new Set(get().suppressions.map((entry) => entry.id))
    const fresh: Suppression[] = []
    for (const entry of entries) {
      const key = `${entry.kind}|${entry.value}`
      if (existing.has(key) || get().suppressions.length + fresh.length >= MAX_SUPPRESSIONS) continue
      existing.add(key)
      fresh.push(ids.has(entry.id) ? { ...entry, id: newSuppressionId() } : entry)
    }
    if (fresh.length === 0) return 0
    // Leads that match an imported entry are removed, as with an entry added by hand.
    const gone = new Set(get().leads.filter((lead) => findSuppression(lead, fresh) !== null).map((lead) => lead.id))
    set((state) => ({ suppressions: [...state.suppressions, ...fresh], leads: withoutRefs(state.leads.filter((lead) => !gone.has(lead.id)), gone) }))
    return fresh.length
  },

  setReview: (ids, review) => {
    const chosen = new Set(ids)
    set((state) => ({ leads: state.leads.map((lead) => (chosen.has(lead.id) ? { ...lead, review } : lead)) }))
  },

  setVerified: (ids, verified) => {
    const chosen = new Set(ids)
    const { keywords } = settings()
    set((state) => ({
      leads: state.leads.map((lead) =>
        chosen.has(lead.id) ? finalizeLead({ ...lead, verification: verified ? 'manually-verified' : 'unverified' }, keywords) : lead,
      ),
    }))
  },

  setNotes: (id, patch) =>
    set((state) => ({
      leads: state.leads.map((lead) =>
        lead.id === id
          ? {
              ...lead,
              notes: patch.notes === undefined ? lead.notes : cleanText(patch.notes, MAX_NOTE_LENGTH),
              consentNote: patch.consentNote === undefined ? lead.consentNote : cleanText(patch.consentNote, MAX_NOTE_LENGTH),
            }
          : lead,
      ),
    })),

  deleteLeads: (ids) => {
    const gone = new Set(ids)
    const before = get().leads.length
    const kept = get().leads.filter((lead) => !gone.has(lead.id))
    set({ leads: withoutRefs(kept, gone) })
    return before - kept.length
  },

  mergeSelected: (ids) => {
    const chosen = new Set(ids)
    const picked = get()
      .leads.filter((lead) => chosen.has(lead.id))
      .sort((a, b) => a.firstSeenAt - b.firstSeenAt)
    const [first, ...rest] = picked
    if (!first || rest.length === 0) return null
    const { keywords } = settings()
    const merged = rest.reduce((acc, lead) => mergeLeads(acc, lead, keywords), first)
    const gone = new Set(rest.map((lead) => lead.id))
    const leads = get()
      .leads.filter((lead) => !gone.has(lead.id))
      .map((lead) => (lead.id === merged.id ? merged : lead))
    set({ leads: withoutRefs(leads, gone) })
    return merged
  },

  suppressLeads: (ids, reason) => {
    const chosen = new Set(ids)
    const picked = get().leads.filter((lead) => chosen.has(lead.id))
    const now = Date.now()
    const existing = new Set(get().suppressions.map((entry) => `${entry.kind}|${entry.value}`))
    const added: Suppression[] = []
    let withoutIdentifiers = 0
    for (const lead of picked) {
      const entries = suppressionsFor(lead, cleanText(reason, 200), now)
      if (entries.length === 0) withoutIdentifiers += 1
      for (const entry of entries) {
        const key = `${entry.kind}|${entry.value}`
        if (existing.has(key) || get().suppressions.length + added.length >= MAX_SUPPRESSIONS) continue
        existing.add(key)
        added.push({ ...entry, id: newSuppressionId() })
      }
    }
    const kept = get().leads.filter((lead) => !chosen.has(lead.id))
    set((state) => ({ suppressions: [...state.suppressions, ...added], leads: withoutRefs(kept, chosen) }))
    return { leads: picked.length, entries: added.length, withoutIdentifiers }
  },

  addSuppression: (kind, value, reason) => {
    const normalized = normalizeSuppressionValue(kind, value, settings().callingCode)
    if (normalized === null) return { ok: false, removedLeads: 0 }
    const state = get()
    if (state.suppressions.length >= MAX_SUPPRESSIONS) return { ok: false, removedLeads: 0 }
    const entry: Suppression = { id: newSuppressionId(), kind, value: normalized, reason: cleanText(reason, 200), addedAt: Date.now() }
    const duplicate = state.suppressions.some((item) => item.kind === kind && item.value === normalized)
    const suppressions = duplicate ? state.suppressions : [...state.suppressions, entry]
    const gone = new Set(state.leads.filter((lead) => findSuppression(lead, [entry]) !== null).map((lead) => lead.id))
    set({ suppressions, leads: withoutRefs(state.leads.filter((lead) => !gone.has(lead.id)), gone) })
    return { ok: true, removedLeads: gone.size }
  },

  removeSuppression: (id) => set((state) => ({ suppressions: state.suppressions.filter((entry) => entry.id !== id) })),
  clearSuppressions: () => set({ suppressions: [] }),
  clearAll: () => set({ leads: [], lastIngest: EMPTY_INGEST_STATS, totals: EMPTY_INGEST_STATS }),

  rescore: () => {
    const { keywords } = settings()
    set((state) => ({ leads: state.leads.map((lead) => finalizeLead(lead, keywords)) }))
  },
}))

// Keep the Dashboard count in step with the managed leads, however they change.
useLeadsStore.subscribe((state, previous) => {
  if (state.leads.length !== previous.leads.length) useMetricsStore.getState().setMetrics({ uniqueLeads: state.leads.length })
})

// Changing the keywords re-scores existing leads at once.
useLeadSettingsStore.subscribe((state, previous) => {
  if (state.keywords !== previous.keywords) useLeadsStore.getState().rescore()
})
