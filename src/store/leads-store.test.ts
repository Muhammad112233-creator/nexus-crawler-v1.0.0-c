import { beforeEach, describe, expect, it } from 'vitest'
import { EMPTY_KEYWORDS } from '@/leads/keywords'
import { makeRecord } from '@/leads/helpers.test-util'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useLeadsStore } from '@/store/leads-store'
import { initialMetrics, useMetricsStore } from '@/store/metrics-store'

const store = () => useLeadsStore.getState()

beforeEach(() => {
  store().clearAll()
  store().clearSuppressions()
  useLeadSettingsStore.getState().reset()
  useMetricsStore.setState({ metrics: initialMetrics })
})

const seed = () =>
  store().ingest([
    makeRecord({ name: 'Acme Realty', emails: ['a@acme.test'], phones: ['+924235550100'], website: 'https://acme.test', at: 1 }),
    makeRecord({ name: 'Blue Bakery', emails: ['b@blue.test'], at: 2 }),
    makeRecord({ name: 'Cedar Clinic', emails: ['c@cedar.test'], at: 3 }),
  ])

describe('leads store', () => {
  it('ingests records, merges duplicates and keeps the dashboard count in step', () => {
    seed()
    expect(store().leads).toHaveLength(3)
    expect(useMetricsStore.getState().metrics.uniqueLeads).toBe(3)
    store().ingest([makeRecord({ name: 'Acme Realty', emails: ['a@acme.test'], city: 'Lahore' })])
    expect(store().leads).toHaveLength(3)
    expect(store().totals).toMatchObject({ added: 3, merged: 1 })
    expect(store().lastIngest).toMatchObject({ added: 0, merged: 1 })
  })

  it('changes review and verification, and verified survives a rescore', () => {
    seed()
    const [a, b] = store().leads
    store().setReview([a!.id], 'approved')
    store().setVerified([b!.id], true)
    store().rescore()
    expect(store().leads[0]?.review).toBe('approved')
    expect(store().leads[1]?.verification).toBe('manually-verified')
    store().setVerified([b!.id], false)
    expect(store().leads[1]?.verification).toBe('format-checked')
  })

  it('keeps notes and consent evidence, trimmed and cleaned', () => {
    seed()
    const id = store().leads[0]!.id
    expect(store().leads[0]?.consentNote).toBe('')
    store().setNotes(id, { notes: '  called\u0000 Monday ', consentNote: 'Opted in on our form' })
    expect(store().leads[0]).toMatchObject({ notes: 'called Monday', consentNote: 'Opted in on our form' })
    store().setNotes(id, { notes: 'x'.repeat(900) })
    expect(store().leads[0]?.notes).toHaveLength(500)
    expect(store().leads[0]?.consentNote).toBe('Opted in on our form')
  })

  it('deletes leads and clears references to them', () => {
    store().ingest([makeRecord({ name: 'Smith Dental', phones: ['+92300111'] }), makeRecord({ name: 'Blue Bakery', phones: ['+92300111'] })])
    const [first, second] = store().leads
    expect(first?.possibleDuplicates).toEqual([second?.id])
    expect(store().deleteLeads([second!.id])).toBe(1)
    expect(store().leads).toHaveLength(1)
    expect(store().leads[0]?.possibleDuplicates).toEqual([])
  })

  it('merges chosen leads into the oldest', () => {
    store().ingest([makeRecord({ name: 'Smith Dental', phones: ['+92300111'], at: 5 }), makeRecord({ name: 'Smith Dental Clinic', phones: ['+92300222'], emails: ['s@s.test'], at: 9 })])
    expect(store().leads).toHaveLength(2)
    const merged = store().mergeSelected(store().leads.map((lead) => lead.id))
    expect(merged?.phones).toEqual(['+92300111', '+92300222'])
    expect(store().leads).toHaveLength(1)
    expect(store().mergeSelected([store().leads[0]!.id])).toBeNull()
  })

  it('suppresses leads: removes them and remembers how to recognise them', () => {
    seed()
    const [a, b] = store().leads
    const outcome = store().suppressLeads([a!.id], 'asked to stop')
    expect(outcome).toMatchObject({ leads: 1, withoutIdentifiers: 0 })
    expect(outcome.entries).toBe(3)
    expect(store().leads.map((lead) => lead.id)).not.toContain(a!.id)
    expect(store().suppressions.map((entry) => entry.kind).sort()).toEqual(['domain', 'email', 'phone'])
    store().ingest([makeRecord({ name: 'Acme again', emails: ['a@acme.test'] })])
    expect(store().leads.some((lead) => lead.name === 'Acme again')).toBe(false)
    expect(store().lastIngest.skippedSuppressed).toBe(1)
    expect(store().leads.map((lead) => lead.id)).toContain(b!.id)
  })

  it('reports leads that had nothing to remember', () => {
    store().ingest([makeRecord({ name: 'Nameonly' })])
    expect(store().suppressLeads([store().leads[0]!.id], '')).toMatchObject({ leads: 1, entries: 0, withoutIdentifiers: 1 })
  })

  it('adds a manual suppression, removes matching leads, and rejects bad values', () => {
    seed()
    expect(store().addSuppression('domain', 'https://www.blue.test/x', 'unsubscribed')).toEqual({ ok: true, removedLeads: 1 })
    expect(store().leads).toHaveLength(2)
    expect(store().addSuppression('email', 'not an email', '')).toEqual({ ok: false, removedLeads: 0 })
    expect(store().addSuppression('domain', 'blue.test', '')).toMatchObject({ ok: true })
    expect(store().suppressions).toHaveLength(1)
    store().removeSuppression(store().suppressions[0]!.id)
    expect(store().suppressions).toHaveLength(0)
  })

  it('re-scores existing leads when the keywords change', () => {
    seed()
    expect(store().leads[0]?.relevance.label).toBe('unscored')
    useLeadSettingsStore.getState().setKeywords({ ...EMPTY_KEYWORDS, primary: ['realty'] })
    expect(store().leads[0]?.relevance.label).toBe('relevant')
    expect(store().leads[1]?.relevance.label).toBe('irrelevant')
  })

  it('imports leads: merges duplicates, honours the do-not-contact list, re-scores with current keywords', () => {
    seed()
    useLeadSettingsStore.getState().setKeywords({ ...EMPTY_KEYWORDS, primary: ['bakery'] })
    store().addSuppression('domain', 'cedar.test', '')
    const incoming = [
      { ...store().leads[1]!, id: 'imported-1', review: 'approved' as const },
      { ...store().leads[0]!, id: 'imported-2', name: 'Cedar Clinic', emails: ['c@cedar.test'], phones: [], website: null, sources: [{ url: 'http://x.test/c', foundAt: 1 }] },
      { ...store().leads[0]!, id: 'imported-3', name: 'Dune Dental', emails: ['d@dune.test'], phones: [], website: null, sources: [{ url: 'http://x.test/d', foundAt: 2 }], relevance: { score: 99, label: 'relevant' as const, matched: [], excludedBy: [] } },
    ]
    const stats = store().importLeads(incoming)
    expect(stats).toMatchObject({ added: 1, merged: 1, skippedSuppressed: 1 })
    expect(store().leads.map((lead) => lead.name)).toContain('Dune Dental')
    expect(store().leads.find((lead) => lead.name === 'Dune Dental')?.relevance.label).toBe('irrelevant')
    expect(store().leads.find((lead) => lead.name === 'Blue Bakery')?.review).toBe('approved')
  })

  it('imports suppressions once, and removes leads they match', () => {
    seed()
    const entries = [
      { id: 'a', kind: 'email' as const, value: 'b@blue.test', reason: '', addedAt: 1 },
      { id: 'b', kind: 'email' as const, value: 'b@blue.test', reason: '', addedAt: 1 },
    ]
    expect(store().importSuppressions(entries)).toBe(1)
    expect(store().importSuppressions(entries)).toBe(0)
    expect(store().leads.map((lead) => lead.name)).not.toContain('Blue Bakery')
  })

  it('clears everything on request', () => {
    seed()
    store().clearAll()
    expect(store().leads).toEqual([])
    expect(useMetricsStore.getState().metrics.uniqueLeads).toBe(0)
  })
})

describe('lead settings store', () => {
  it('normalises keywords and the calling code, and survives bad input', () => {
    useLeadSettingsStore.getState().setCallingCode('+92')
    expect(useLeadSettingsStore.getState().callingCode).toBe('92')
    useLeadSettingsStore.getState().setCallingCode('abc')
    expect(useLeadSettingsStore.getState().callingCode).toBe('')
    useLeadSettingsStore.getState().setKeywords({ primary: ['a', 'a', ' b '], secondary: [], exact: [], negative: [] })
    expect(useLeadSettingsStore.getState().keywords.primary).toEqual(['a', 'b'])
  })
})
