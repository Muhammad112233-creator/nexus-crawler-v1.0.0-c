import { describe, expect, it } from 'vitest'
import { recordToLead } from '@/leads/dedupe'
import { defaultOptions, makeRecord } from '@/leads/helpers.test-util'
import { findSuppression, normalizeSuppressionValue, suppressionsFor } from '@/leads/suppression'
import type { Suppression } from '@/leads/types'

const entry = (kind: Suppression['kind'], value: string): Suppression => ({ id: `${kind}-${value}`, kind, value, reason: '', addedAt: 1 })

describe('normalizeSuppressionValue', () => {
  it('accepts valid values and cleans them', () => {
    expect(normalizeSuppressionValue('email', ' Info@Acme.Test ')).toBe('info@acme.test')
    expect(normalizeSuppressionValue('domain', 'https://www.Acme.test/contact')).toBe('acme.test')
    expect(normalizeSuppressionValue('domain', 'acme.test')).toBe('acme.test')
    expect(normalizeSuppressionValue('phone', '042 3555 0100', '92')).toBe('+924235550100')
    expect(normalizeSuppressionValue('phone', '+92 42 3555 0100')).toBe('+924235550100')
    expect(normalizeSuppressionValue('social', 'https://www.facebook.com/Acme/?ref=x#top')).toBe('https://www.facebook.com/acme')
  })
  it('rejects values that are not valid for the kind', () => {
    expect(normalizeSuppressionValue('email', 'nope')).toBeNull()
    expect(normalizeSuppressionValue('domain', 'localhost')).toBeNull()
    expect(normalizeSuppressionValue('domain', 'a b.test')).toBeNull()
    expect(normalizeSuppressionValue('phone', 'call me')).toBeNull()
    expect(normalizeSuppressionValue('social', 'javascript:alert(1)')).toBeNull()
    expect(normalizeSuppressionValue('email', '')).toBeNull()
  })
})

describe('findSuppression', () => {
  const lead = recordToLead(
    makeRecord({ name: 'Acme', website: 'https://www.acme.test', emails: ['sales@mail.acme.test'], phones: ['+924235550100'], socials: [{ platform: 'facebook', url: 'https://www.facebook.com/acme' }] }),
    defaultOptions(),
  )
  it('matches on each kind', () => {
    expect(findSuppression(lead, [entry('email', 'sales@mail.acme.test')])).not.toBeNull()
    expect(findSuppression(lead, [entry('phone', '+924235550100')])).not.toBeNull()
    expect(findSuppression(lead, [entry('social', 'https://www.facebook.com/acme')])).not.toBeNull()
    expect(findSuppression(lead, [entry('domain', 'acme.test')])).not.toBeNull()
  })
  it('does not match unrelated entries or sibling domains', () => {
    expect(findSuppression(lead, [entry('domain', 'cme.test'), entry('email', 'other@acme.test')])).toBeNull()
  })
  it('never suppresses on an inferred website', () => {
    const inferred = recordToLead(makeRecord({ name: 'Shop', website: 'https://directory.test', websiteFrom: 'page-url' }), defaultOptions())
    expect(findSuppression(inferred, [entry('domain', 'directory.test')])).toBeNull()
  })
})

describe('suppressionsFor', () => {
  it('remembers every way the lead could be found again', () => {
    const lead = recordToLead(makeRecord({ website: 'https://acme.test', emails: ['a@acme.test'], phones: ['+92300111222'], socials: [{ platform: 'x', url: 'https://x.com/acme' }] }), defaultOptions())
    const kinds = suppressionsFor(lead, 'asked to stop', 5).map((item) => item.kind).sort()
    expect(kinds).toEqual(['domain', 'email', 'phone', 'social'])
  })
  it('returns nothing for a lead with no contact values', () => {
    expect(suppressionsFor(recordToLead(makeRecord({ name: 'Nameonly' }), defaultOptions()), '', 1)).toEqual([])
  })
})
