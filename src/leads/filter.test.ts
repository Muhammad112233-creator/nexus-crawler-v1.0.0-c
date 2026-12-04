import { describe, expect, it } from 'vitest'
import { recordToLead } from '@/leads/dedupe'
import { COMPLETE_QUALITY, countriesOf, DEFAULT_FILTER, filterLeads, sortLeads, summarize } from '@/leads/filter'
import { defaultOptions, makeRecord } from '@/leads/helpers.test-util'

const leads = [
  recordToLead(makeRecord({ name: 'Acme Realty', emails: ['a@acme.test'], phones: ['+92300111222'], city: 'Lahore', country: 'Pakistan', at: 3 }), defaultOptions()),
  recordToLead(makeRecord({ name: 'Blue Bakery', emails: ['b@blue.test'], country: 'Germany', at: 2 }), defaultOptions()),
  recordToLead(makeRecord({ name: 'Zed Studio', at: 1 }), defaultOptions()),
]

describe('filterLeads', () => {
  it('searches across fields, all terms required', () => {
    expect(filterLeads(leads, { ...DEFAULT_FILTER, query: 'acme lahore' })).toHaveLength(1)
    expect(filterLeads(leads, { ...DEFAULT_FILTER, query: 'acme germany' })).toHaveLength(0)
  })
  it('filters by missing field, quality, country and verification', () => {
    expect(filterLeads(leads, { ...DEFAULT_FILTER, missing: 'email' }).map((lead) => lead.name)).toEqual(['Zed Studio'])
    expect(filterLeads(leads, { ...DEFAULT_FILTER, minQuality: 50 })).toHaveLength(1)
    expect(filterLeads(leads, { ...DEFAULT_FILTER, country: 'Germany' })).toHaveLength(1)
    expect(filterLeads(leads, { ...DEFAULT_FILTER, verification: 'unverified' })).toHaveLength(1)
  })
  it('keeps everything with the default filter', () => {
    expect(filterLeads(leads, DEFAULT_FILTER)).toHaveLength(3)
  })
})

describe('sortLeads', () => {
  it('sorts by quality, name and newest without changing the input', () => {
    expect(sortLeads(leads, 'quality')[0]?.name).toBe('Acme Realty')
    expect(sortLeads(leads, 'name').map((lead) => lead.name)).toEqual(['Acme Realty', 'Blue Bakery', 'Zed Studio'])
    expect(sortLeads(leads, 'newest')[0]?.name).toBe('Acme Realty')
    expect(leads[0]?.name).toBe('Acme Realty')
  })
  it('puts unnamed leads last by name', () => {
    const unnamed = recordToLead(makeRecord({ emails: ['x@x.test'] }), defaultOptions())
    expect(sortLeads([unnamed, ...leads], 'name').at(-1)).toBe(unnamed)
  })
})

describe('summarize', () => {
  it('counts the groups', () => {
    const summary = summarize(leads)
    expect(summary).toMatchObject({ total: 3, needsReview: 3, formatChecked: 2, withoutContact: 1 })
    expect(summary.complete).toBe(leads.filter((lead) => lead.quality >= COMPLETE_QUALITY).length)
  })
  it('lists distinct countries', () => {
    expect(countriesOf(leads)).toEqual(['Germany', 'Pakistan'])
  })
})
