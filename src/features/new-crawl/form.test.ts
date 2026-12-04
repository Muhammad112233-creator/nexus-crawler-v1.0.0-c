import { validateCrawlConfig } from '@/crawler/config'
import { canIgnoreRobots, DEFAULT_FORM_VALUES, formToConfig, splitLines } from '@/features/new-crawl/form'

const valid = { ...DEFAULT_FORM_VALUES, seedsText: 'http://localhost:4400/', authorized: true, basis: 'owner' as const }

describe('splitLines', () => {
  it('trims, drops blanks and handles every newline style', () => {
    expect(splitLines(' a \r\n\r\nb\rc\n  \n')).toEqual(['a', 'b', 'c'])
    expect(splitLines('')).toEqual([])
  })
})

describe('formToConfig', () => {
  it('converts units: seconds to ms and MiB to bytes', () => {
    const config = formToConfig({ ...valid, timeoutSeconds: '2.5', maxResponseMiB: '0.5' }, 42)
    expect(config.timeoutMs).toBe(2500)
    expect(config.maxResponseBytes).toBe(524_288)
    expect(config.authorization).toEqual({ confirmed: true, basis: 'owner', confirmedAt: 42 })
  })

  it('turns blank or malformed numbers into NaN so validation reports them', () => {
    const config = formToConfig({ ...valid, maxDepth: '', maxPages: 'abc' })
    expect(Number.isNaN(config.maxDepth)).toBe(true)
    expect(Number.isNaN(config.maxPages)).toBe(true)
    const result = validateCrawlConfig(config)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/Maximum depth.*Maximum pages/s)
  })

  it('produces a valid configuration from the default values plus a seed', () => {
    expect(validateCrawlConfig(formToConfig(valid)).ok).toBe(true)
  })

  it('keeps notes only when present and caps their length', () => {
    expect(formToConfig(valid).authorization).not.toHaveProperty('notes')
    expect(formToConfig({ ...valid, notes: 'x'.repeat(900) }).authorization.notes).toHaveLength(500)
  })

  it('does not let the form disable robots.txt for the weakest basis', () => {
    expect(canIgnoreRobots('terms-reviewed')).toBe(false)
    expect(canIgnoreRobots('owner')).toBe(true)
    const result = validateCrawlConfig(formToConfig({ ...valid, basis: 'terms-reviewed', respectRobots: false }))
    expect(result.ok).toBe(false)
  })

  it('requires the authorization checkbox', () => {
    const result = validateCrawlConfig(formToConfig({ ...valid, authorized: false }))
    expect(result.ok).toBe(false)
  })
})
