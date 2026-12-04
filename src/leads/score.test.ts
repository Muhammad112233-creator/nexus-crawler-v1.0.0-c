import { describe, expect, it } from 'vitest'
import { autoVerification, missingFields, qualityScore } from '@/leads/score'

const empty = { name: null, website: null, emails: [], phones: [], socials: [], country: null, city: null, industry: null, description: null }

describe('quality', () => {
  it('is 0 for an empty lead and 100 for a complete one', () => {
    expect(qualityScore(missingFields(empty))).toBe(0)
    const full = { name: 'A', website: 'https://a.example/', emails: ['a@a.example'], phones: ['+9242'], socials: [{ platform: 'x' as const, url: 'https://x.com/a' }], country: 'PK', city: 'L', industry: 'i', description: 'd' }
    expect(missingFields(full)).toEqual([])
    expect(qualityScore([])).toBe(100)
  })
  it('does not count a placeholder email as an email', () => {
    expect(missingFields({ ...empty, emails: ['info@example.com'] })).toContain('email')
    expect(missingFields({ ...empty, emails: ['info@acme.example'] })).not.toContain('email')
  })
  it('weights email and name highest', () => {
    expect(qualityScore(['name'])).toBe(80)
    expect(qualityScore(['description'])).toBe(95)
  })
})

describe('autoVerification', () => {
  it('never goes above format-checked', () => {
    expect(autoVerification({ emails: ['a@b.example'], phones: [] })).toBe('format-checked')
    expect(autoVerification({ emails: [], phones: ['+92300'] })).toBe('format-checked')
    expect(autoVerification({ emails: ['x@example.com'], phones: [] })).toBe('unverified')
    expect(autoVerification({ emails: [], phones: [] })).toBe('unverified')
  })
})
