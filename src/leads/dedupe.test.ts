import { describe, expect, it } from 'vitest'
import { ingestRecords, leadKeys, mergeLeads, recordToLead } from '@/leads/dedupe'
import { EMPTY_KEYWORDS } from '@/leads/keywords'
import { defaultOptions, makeRecord } from '@/leads/helpers.test-util'

describe('recordToLead', () => {
  it('copies fields, attribution and derived values', () => {
    const lead = recordToLead(makeRecord({ url: 'http://a.test/contact', name: 'Acme Realty', emails: ['hi@acme.test'], city: 'Lahore' }), defaultOptions())
    expect(lead).toMatchObject({ name: 'Acme Realty', emails: ['hi@acme.test'], city: 'Lahore', review: 'new', verification: 'format-checked', consentNote: '' })
    expect(lead.sources).toEqual([{ url: 'http://a.test/contact', foundAt: lead.firstSeenAt }])
    expect(lead.missing).toContain('phone')
    expect(lead.quality).toBeGreaterThan(0)
  })
  it('marks a website that is only the page address as inferred', () => {
    expect(recordToLead(makeRecord({ website: 'http://a.test', websiteFrom: 'page-url' }), defaultOptions()).websiteInferred).toBe(true)
    expect(recordToLead(makeRecord({ website: 'http://a.test' }), defaultOptions()).websiteInferred).toBe(false)
  })
})

describe('ingestRecords: merging', () => {
  it('merges records that share an email and keeps both sources', () => {
    const { leads, stats } = ingestRecords(
      [],
      [
        makeRecord({ url: 'http://a.test/contact', name: 'Acme Realty', emails: ['info@acme.test'] }),
        makeRecord({ url: 'http://a.test/about', name: 'Acme Realty', emails: ['info@acme.test'], phones: ['+924235550100'], city: 'Lahore' }),
      ],
      defaultOptions(),
    )
    expect(leads).toHaveLength(1)
    expect(stats).toMatchObject({ added: 1, merged: 1 })
    expect(leads[0]?.sources).toHaveLength(2)
    expect(leads[0]).toMatchObject({ phones: ['+924235550100'], city: 'Lahore' })
  })
  it('merges one number written in different forms when a calling code is set', () => {
    const records = [
      makeRecord({ name: 'Acme', phones: ['+92 42 3555 0100'] }),
      makeRecord({ name: 'Acme', phones: ['042 3555 0100'] }),
      makeRecord({ name: 'Acme', phones: ['0092 42 3555 0100'] }),
    ]
    expect(ingestRecords([], records, defaultOptions({ callingCode: '92' })).leads).toHaveLength(1)
  })
  it('without a calling code, a local number does not match an international one', () => {
    const records = [makeRecord({ name: 'Acme', phones: ['+924235550100'] }), makeRecord({ name: 'Acme', phones: ['04235550100'] })]
    expect(ingestRecords([], records, defaultOptions()).leads).toHaveLength(2)
  })
  it('merges on a declared website and on a shared social profile', () => {
    const social = { platform: 'facebook' as const, url: 'https://www.facebook.com/acme' }
    expect(ingestRecords([], [makeRecord({ website: 'https://www.acme.test/' }), makeRecord({ website: 'http://acme.test/contact' })], defaultOptions()).leads).toHaveLength(1)
    expect(ingestRecords([], [makeRecord({ socials: [social] }), makeRecord({ socials: [social] })], defaultOptions()).leads).toHaveLength(1)
  })
  it('merges the same page seen again and keeps one source', () => {
    const first = makeRecord({ url: 'http://a.test/x', name: 'Acme', emails: ['a@a.test'] })
    const { leads } = ingestRecords([], [first, { ...first, extractedAt: first.extractedAt + 5000 }], defaultOptions())
    expect(leads).toHaveLength(1)
    expect(leads[0]?.sources).toHaveLength(1)
    expect(leads[0]?.lastSeenAt).toBe(first.extractedAt + 5000)
  })
  it('joins two existing leads when a new record bridges them, into the oldest', () => {
    const base = ingestRecords([], [makeRecord({ name: 'Acme', emails: ['a@a.test'], at: 10 }), makeRecord({ name: 'Acme', phones: ['+924235550100'], at: 20 })], defaultOptions())
    expect(base.leads).toHaveLength(2)
    const bridged = ingestRecords(base.leads, [makeRecord({ name: 'Acme', emails: ['a@a.test'], phones: ['+924235550100'], at: 30 })], defaultOptions())
    expect(bridged.leads).toHaveLength(1)
    expect(bridged.leads[0]?.firstSeenAt).toBe(10)
    expect(bridged.leads[0]?.emails).toEqual(['a@a.test'])
  })
  it('does not change its input', () => {
    const base = ingestRecords([], [makeRecord({ name: 'Acme', emails: ['a@a.test'] })], defaultOptions()).leads
    const snapshot = JSON.stringify(base)
    ingestRecords(base, [makeRecord({ name: 'Acme', emails: ['a@a.test'], phones: ['+92300111222'] })], defaultOptions())
    expect(JSON.stringify(base)).toBe(snapshot)
  })
})

describe('ingestRecords: collision safeguards', () => {
  it('does not merge different names that share a phone, and flags them for review', () => {
    const { leads, stats } = ingestRecords(
      [],
      [makeRecord({ name: 'Smith Dental', phones: ['+924235550100'] }), makeRecord({ name: 'Blue Bakery', phones: ['+924235550100'] })],
      defaultOptions(),
    )
    expect(leads).toHaveLength(2)
    expect(stats.flaggedPossibleDuplicates).toBe(1)
    expect(leads[0]?.possibleDuplicates).toEqual([leads[1]?.id])
    expect(leads[1]?.possibleDuplicates).toEqual([leads[0]?.id])
  })
  it('never uses the website a page merely sits on as a key (directory sites)', () => {
    const records = [
      makeRecord({ name: 'Shop One', website: 'https://directory.test', websiteFrom: 'page-url' }),
      makeRecord({ name: 'Shop One', website: 'https://directory.test', websiteFrom: 'page-url' }),
    ]
    expect(leadKeys(recordToLead(records[0]!, defaultOptions())).some((key) => key.startsWith('w:'))).toBe(false)
    expect(ingestRecords([], records, defaultOptions()).leads).toHaveLength(2)
  })
  it('never uses placeholder emails as a key', () => {
    const records = [makeRecord({ name: 'A', emails: ['info@example.com'] }), makeRecord({ name: 'A', emails: ['info@example.com'] })]
    expect(ingestRecords([], records, defaultOptions()).leads).toHaveLength(2)
  })
  it('lets a nameless record merge into a named lead', () => {
    const { leads } = ingestRecords([], [makeRecord({ name: 'Acme', emails: ['a@a.test'] }), makeRecord({ emails: ['a@a.test'], phones: ['+92300111222'] })], defaultOptions())
    expect(leads).toHaveLength(1)
    expect(leads[0]?.name).toBe('Acme')
  })
  it('drops flags that point at leads that no longer exist', () => {
    const flagged = ingestRecords([], [makeRecord({ name: 'Smith Dental', phones: ['+92300111'] }), makeRecord({ name: 'Blue Bakery', phones: ['+92300111'] })], defaultOptions()).leads
    const first = flagged[0]!
    const second = flagged[1]!
    const joined = ingestRecords([{ ...first, possibleDuplicates: ['lead-gone'] }, second], [], defaultOptions())
    expect(joined.leads[0]?.possibleDuplicates).toEqual([])
  })
})

describe('ingestRecords: limits and suppression', () => {
  it('skips suppressed leads and counts them', () => {
    const { leads, stats } = ingestRecords([], [makeRecord({ name: 'Acme', emails: ['a@a.test'] }), makeRecord({ name: 'B', emails: ['b@b.test'] })], defaultOptions({ suppressions: [{ id: 's1', kind: 'domain', value: 'a.test', reason: '', addedAt: 1 }] }))
    expect(leads.map((lead) => lead.name)).toEqual(['B'])
    expect(stats.skippedSuppressed).toBe(1)
  })
  it('stops adding at the lead limit but still merges into existing leads', () => {
    const base = ingestRecords([], [makeRecord({ name: 'One', emails: ['1@a.test'] })], defaultOptions({ })).leads
    const { leads, stats } = ingestRecords(base, [makeRecord({ name: 'Two', emails: ['2@a.test'] }), makeRecord({ name: 'One', emails: ['1@a.test'], city: 'Lahore' })], { ...defaultOptions(), maxLeads: 1 })
    expect(leads).toHaveLength(1)
    expect(stats).toMatchObject({ skippedFull: 1, merged: 1 })
    expect(leads[0]?.city).toBe('Lahore')
  })
})

describe('mergeLeads', () => {
  it('keeps the person’s decisions and prefers a declared website over an inferred one', () => {
    const base = { ...recordToLead(makeRecord({ name: 'Acme', website: 'https://pages.test', websiteFrom: 'page-url', emails: ['a@a.test'] }), defaultOptions()), review: 'approved' as const, verification: 'manually-verified' as const, notes: 'called' }
    const incoming = recordToLead(makeRecord({ name: 'Acme', website: 'https://acme.test' }), defaultOptions())
    const merged = mergeLeads(base, incoming, EMPTY_KEYWORDS)
    expect(merged).toMatchObject({ review: 'approved', verification: 'manually-verified', notes: 'called', website: 'https://acme.test', websiteInferred: false })
  })
  it('re-scores relevance after a merge', () => {
    const keywords = { ...EMPTY_KEYWORDS, primary: ['dentist'] }
    const base = recordToLead(makeRecord({ name: 'Smile Clinic', emails: ['a@a.test'] }), defaultOptions({ keywords }))
    expect(base.relevance.label).toBe('irrelevant')
    const merged = mergeLeads(base, recordToLead(makeRecord({ name: 'Smile Clinic', emails: ['a@a.test'], industry: 'Dentist' }), defaultOptions({ keywords })), keywords)
    expect(merged.relevance.label).toBe('relevant')
  })
})

describe('ingestRecords: scale', () => {
  it('handles the full lead limit plus the same number of duplicates quickly', () => {
    const distinct = Array.from({ length: 5000 }, (_, i) => makeRecord({ url: `http://s.test/${i}`, name: `Business ${i}`, emails: [`b${i}@s${i}.test`], at: i }))
    const duplicates = Array.from({ length: 5000 }, (_, i) => makeRecord({ url: `http://s.test/dup-${i}`, name: `Business ${i}`, emails: [`b${i}@s${i}.test`], phones: ['+92300' + String(1000000 + i)], at: 10_000 + i }))
    const started = performance.now()
    const first = ingestRecords([], distinct, defaultOptions())
    const second = ingestRecords(first.leads, duplicates, defaultOptions())
    const elapsed = performance.now() - started
    expect(first.leads).toHaveLength(5000)
    expect(second.leads).toHaveLength(5000)
    expect(second.stats).toMatchObject({ added: 0, merged: 5000 })
    expect(elapsed).toBeLessThan(8000)
  })
})
