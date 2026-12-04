import { CONFIG_LIMITS, CrawlConfigError, resolveCrawlConfig, validateCrawlConfig } from '@/crawler/config'
import type { CrawlConfig } from '@/crawler/types'
import { makeConfig } from '@/test/crawl-helpers'

const errorsOf = (config: CrawlConfig): string[] => {
  const result = validateCrawlConfig(config)
  return result.ok ? [] : result.errors
}

describe('validateCrawlConfig', () => {
  it('accepts a valid local configuration and resolves seeds and origins', () => {
    const result = validateCrawlConfig(
      makeConfig({
        seedUrls: ['http://localhost:4400/#a', 'http://localhost:4400/'],
        additionalOrigins: ['http://127.0.0.1:4401/ignored/path'],
      }),
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.config.seeds).toEqual(['http://localhost:4400/'])
      expect(result.config.allowedOrigins).toEqual(['http://localhost:4400', 'http://127.0.0.1:4401'])
    }
  })

  it('requires explicit authorization', () => {
    expect(errorsOf(makeConfig({ authorization: { confirmed: false, basis: 'owner', confirmedAt: 1 } })).join()).toMatch(
      /authorized/,
    )
    const missing = makeConfig()
    // @ts-expect-error simulate a malformed object coming from storage
    missing.authorization = undefined
    expect(errorsOf(missing).join()).toMatch(/authorized/)
  })

  it('rejects an unknown authorization basis', () => {
    // @ts-expect-error invalid basis on purpose
    expect(errorsOf(makeConfig({ authorization: { confirmed: true, basis: 'because', confirmedAt: 1 } })).join()).toMatch(
      /basis/,
    )
  })

  it('reports every invalid seed with its position', () => {
    const errors = errorsOf(makeConfig({ seedUrls: ['http://localhost:4400/', 'ftp://x', 'nope'] }))
    expect(errors).toHaveLength(2)
    expect(errors[0]).toMatch(/^Seed URL 2:/)
    expect(errors[1]).toMatch(/^Seed URL 3:/)
  })

  it('requires at least one seed and caps the number of seeds', () => {
    expect(errorsOf(makeConfig({ seedUrls: [] })).join()).toMatch(/at least one seed/)
    const many = Array.from({ length: CONFIG_LIMITS.seedUrls.max + 1 }, (_, i) => `http://localhost:4400/${i}`)
    expect(errorsOf(makeConfig({ seedUrls: many })).join()).toMatch(/at most 50 seed/)
  })

  it('validates additional origins', () => {
    expect(errorsOf(makeConfig({ additionalOrigins: ['ftp://x'] })).join()).toMatch(/Additional origin 1/)
  })

  it.each([
    ['maxDepth', -1],
    ['maxDepth', 11],
    ['maxDepth', 1.5],
    ['maxPages', 0],
    ['maxPages', 10_001],
    ['requestDelayMs', -5],
    ['timeoutMs', 5],
    ['maxResponseBytes', 10],
    ['concurrencyPerOrigin', 0],
    ['concurrencyPerOrigin', 5],
    ['maxRetries', 4],
    ['maxQueueSize', 0],
  ] as const)('rejects %s = %s', (key, value) => {
    expect(errorsOf(makeConfig({ [key]: value }))).not.toHaveLength(0)
  })

  it('rejects NaN and non-numbers', () => {
    expect(errorsOf(makeConfig({ maxPages: Number.NaN }))).not.toHaveLength(0)
    // @ts-expect-error wrong type on purpose
    expect(errorsOf(makeConfig({ maxPages: '50' }))).not.toHaveLength(0)
  })

  it('enforces a minimum delay for non-local sites but not for localhost', () => {
    expect(errorsOf(makeConfig({ seedUrls: ['https://example.com/'], requestDelayMs: 100 })).join()).toMatch(/at least 250 ms/)
    expect(errorsOf(makeConfig({ seedUrls: ['https://example.com/'], requestDelayMs: 250 }))).toHaveLength(0)
    expect(errorsOf(makeConfig({ seedUrls: ['http://localhost:4400/'], requestDelayMs: 0 }))).toHaveLength(0)
  })

  it('applies the delay floor to additional origins too', () => {
    const errors = errorsOf(makeConfig({ additionalOrigins: ['https://example.com'], requestDelayMs: 0 }))
    expect(errors.join()).toMatch(/at least 250 ms/)
  })

  it('only lets owners or permission holders ignore robots.txt', () => {
    const base = { respectRobots: false }
    expect(errorsOf(makeConfig({ ...base, authorization: { confirmed: true, basis: 'terms-reviewed', confirmedAt: 1 } })).join()).toMatch(
      /robots\.txt/,
    )
    expect(errorsOf(makeConfig({ ...base, authorization: { confirmed: true, basis: 'owner', confirmedAt: 1 } }))).toHaveLength(0)
    expect(
      errorsOf(makeConfig({ ...base, authorization: { confirmed: true, basis: 'written-permission', confirmedAt: 1 } })),
    ).toHaveLength(0)
  })

  it('warns, without blocking, about local and private addresses', () => {
    const result = validateCrawlConfig(makeConfig({ seedUrls: ['http://192.168.1.5/'], requestDelayMs: 500 }))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toMatch(/DNS rebinding/)
    }
  })

  it('does not warn for public hosts', () => {
    const result = validateCrawlConfig(makeConfig({ seedUrls: ['https://example.com/'], requestDelayMs: 1000 }))
    expect(result.ok && result.warnings).toEqual([])
  })
})

describe('resolveCrawlConfig', () => {
  it('returns the resolved config', () => {
    expect(resolveCrawlConfig(makeConfig()).allowedOrigins).toEqual(['http://localhost:4400'])
  })

  it('throws a CrawlConfigError that lists the problems', () => {
    try {
      resolveCrawlConfig(makeConfig({ seedUrls: [] }))
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(CrawlConfigError)
      expect((error as CrawlConfigError).errors.length).toBeGreaterThan(0)
    }
  })
})
