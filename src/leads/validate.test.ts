import { describe, expect, it } from 'vitest'
import { recordToLead } from '@/leads/dedupe'
import { defaultOptions, makeRecord } from '@/leads/helpers.test-util'
import { validateAll, validateLead, validateSuppression } from '@/leads/validate'

const good = () => recordToLead(makeRecord({ name: 'Acme', website: 'https://acme.test', emails: ['a@acme.test'], phones: ['+924235550100'], socials: [{ platform: 'x', url: 'https://x.com/acme' }], city: 'Lahore' }), defaultOptions())

describe('validateLead', () => {
  it('round-trips a valid lead through JSON unchanged', () => {
    const lead = good()
    expect(validateLead(JSON.parse(JSON.stringify(lead)))).toEqual(lead)
  })
  it('rejects non-objects, missing ids and leads without a usable source', () => {
    expect(validateLead(null)).toBeNull()
    expect(validateLead('x')).toBeNull()
    expect(validateLead([])).toBeNull()
    expect(validateLead({ ...good(), id: '' })).toBeNull()
    expect(validateLead({ ...good(), id: 'has space' })).toBeNull()
    expect(validateLead({ ...good(), sources: [] })).toBeNull()
    expect(validateLead({ ...good(), sources: [{ url: 'javascript:alert(1)', foundAt: 1 }] })).toBeNull()
  })
  it('drops unsafe or malformed values instead of trusting them', () => {
    const lead = validateLead({
      ...good(),
      website: 'javascript:alert(1)',
      emails: ['not-an-email', 'ok@acme.test', 42],
      phones: ['+924235550100', 'call me', '12'],
      socials: [{ platform: 'x', url: 'https://x.com/ok' }, { platform: 'evil', url: 'https://x.com/no' }, { platform: 'x', url: 'data:text/html,hi' }],
    })
    expect(lead?.website).toBeNull()
    expect(lead?.emails).toEqual(['ok@acme.test'])
    expect(lead?.phones).toEqual(['+924235550100'])
    expect(lead?.socials).toEqual([{ platform: 'x', url: 'https://x.com/ok' }])
  })
  it('falls back to safe defaults for bad enums, and recomputes derived values', () => {
    const lead = validateLead({ ...good(), review: 'hacked', verification: 'yes', quality: 1000, missing: ['everything'], relevance: { score: 9999, label: 'wow', matched: ['k'] } })
    expect(lead).toMatchObject({ review: 'new', verification: 'unverified' })
    expect(lead?.quality).toBeLessThanOrEqual(100)
    expect(lead?.missing).not.toContain('everything')
    expect(lead?.relevance).toMatchObject({ score: 100, label: 'unscored' })
  })
  it('does not let unknown fields or prototype keys through', () => {
    const lead = validateLead(JSON.parse('{"id":"x1","sources":[{"url":"https://a.test/","foundAt":5}],"__proto__":{"admin":true},"extra":"x","custom":{"__proto__":["bad"],"Col":["v"]}}'))
    expect(lead).not.toBeNull()
    expect(lead).not.toHaveProperty('extra')
    expect(Object.keys(lead?.custom ?? {})).toEqual(['Col'])
    expect(({} as { admin?: boolean }).admin).toBeUndefined()
  })
  it('caps lengths and strips control characters', () => {
    const lead = validateLead({ ...good(), name: 'A\u0000B'.repeat(400), notes: 'n'.repeat(5000) })
    expect(lead?.name?.length).toBeLessThanOrEqual(500)
    expect(lead?.name).not.toContain('\u0000')
    expect(lead?.notes).toHaveLength(500)
  })
})

describe('validateSuppression', () => {
  it('accepts a valid entry and rejects bad kinds', () => {
    expect(validateSuppression({ id: 's1', kind: 'email', value: 'a@b.test', reason: 'x', addedAt: 5 })).toMatchObject({ kind: 'email', value: 'a@b.test' })
    expect(validateSuppression({ id: 's1', kind: 'ip', value: '1.2.3.4' })).toBeNull()
    expect(validateSuppression({ kind: 'email', value: 'a@b.test' })).toBeNull()
  })
})

describe('validateAll', () => {
  it('counts rejected and duplicate ids and respects the maximum', () => {
    const a = good()
    const result = validateAll([a, a, { nope: 1 }, { ...a, id: 'second' }], (item) => validateLead(item), 3)
    expect(result.items.map((lead) => lead.id)).toEqual([a.id])
    expect(result.rejected).toBe(3)
    expect(validateAll('not a list', (item) => validateLead(item), 10)).toEqual({ items: [], rejected: 0 })
  })
})
