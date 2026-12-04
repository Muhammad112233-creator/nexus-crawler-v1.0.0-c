import { describe, expect, it } from 'vitest'
import { canonicalPhone, hostOf, nameOverlap, namesCompatible, normalizeCallingCode, phoneKey, tokenize } from '@/leads/match'

describe('tokenize', () => {
  it('lower-cases, removes accents and splits on punctuation', () => {
    expect(tokenize('Café Zürich — Bäckerei!')).toEqual(['cafe', 'zurich', 'backerei'])
  })
  it('keeps letters from other scripts', () => {
    expect(tokenize('جائیداد کا دفتر').length).toBe(3)
  })
})

describe('names', () => {
  it('ignores legal suffixes', () => {
    expect(nameOverlap('Acme Realty Pvt. Ltd.', 'ACME realty')).toBe(1)
  })
  it('treats a missing name as compatible', () => {
    expect(namesCompatible(null, 'Acme')).toBe(true)
  })
  it('treats one name containing the other as compatible', () => {
    expect(namesCompatible('Acme', 'Acme Realty Lahore')).toBe(true)
  })
  it('flags clearly different names', () => {
    expect(namesCompatible('Smith Dental', 'Smith Law')).toBe(false)
    expect(namesCompatible('Acme Realty', 'Blue Bakery')).toBe(false)
  })
})

describe('phones', () => {
  it('brings one number written three ways to one form when a calling code is set', () => {
    expect(canonicalPhone('+924235550100', '92')).toBe('+924235550100')
    expect(canonicalPhone('924235550100', '92')).toBe('+924235550100')
    expect(canonicalPhone('04235550100', '92')).toBe('+924235550100')
    expect(canonicalPhone('00924235550100', '92')).toBe('+924235550100')
    expect(canonicalPhone('00924235550100', '')).toBe('+924235550100')
    expect(canonicalPhone('4235550100', '92')).toBe('+924235550100')
  })
  it('leaves numbers without "+" alone when no calling code is set', () => {
    expect(canonicalPhone('04235550100', '')).toBe('04235550100')
    expect(phoneKey('04235550100')).toBe('local:04235550100')
    expect(phoneKey('+924235550100')).toBe('+924235550100')
  })
  it('does not double the code on a number that already starts with it', () => {
    expect(canonicalPhone('15551234567', '1')).toBe('+15551234567')
    expect(canonicalPhone('5551234567', '1')).toBe('+15551234567')
  })
  it('normalises the calling code input', () => {
    expect(normalizeCallingCode('+92')).toBe('92')
    expect(normalizeCallingCode('0092')).toBe('92')
    expect(normalizeCallingCode('abc')).toBe('')
    expect(normalizeCallingCode('12345')).toBe('')
  })
})

describe('hostOf', () => {
  it('drops www and rejects other schemes', () => {
    expect(hostOf('https://WWW.Acme.example/x')).toBe('acme.example')
    expect(hostOf('javascript:alert(1)')).toBeNull()
    expect(hostOf('nonsense')).toBeNull()
  })
})
