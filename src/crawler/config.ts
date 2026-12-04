import { classifyHost, parseOrigin, parseSeedUrl } from '@/crawler/url'
import type { CrawlConfig, ResolvedCrawlConfig } from '@/crawler/types'

export const MIN_DELAY_NON_LOCAL_MS = 250

export const DEFAULT_CRAWL_SETTINGS = {
  additionalOrigins: [] as string[],
  maxDepth: 2,
  maxPages: 50,
  requestDelayMs: 1000,
  timeoutMs: 15_000,
  maxResponseBytes: 2 * 1024 * 1024,
  concurrencyPerOrigin: 1,
  respectRobots: true,
  maxRetries: 1,
  maxQueueSize: 5000,
}

/** Hard limits enforced by the engine. The New Crawl form applies tighter ones. */
export const CONFIG_LIMITS = {
  seedUrls: { min: 1, max: 50 },
  additionalOrigins: { max: 50 },
  maxDepth: { min: 0, max: 10 },
  maxPages: { min: 1, max: 10_000 },
  requestDelayMs: { min: 0, max: 60_000 },
  timeoutMs: { min: 10, max: 120_000 },
  maxResponseBytes: { min: 1024, max: 20 * 1024 * 1024 },
  concurrencyPerOrigin: { min: 1, max: 4 },
  maxRetries: { min: 0, max: 3 },
  maxQueueSize: { min: 1, max: 50_000 },
} as const

export type ConfigValidation =
  | { ok: true; config: ResolvedCrawlConfig; warnings: string[] }
  | { ok: false; errors: string[] }

export class CrawlConfigError extends Error {
  readonly errors: string[]
  constructor(errors: string[]) {
    super(`Invalid crawl configuration: ${errors.join(' ')}`)
    this.name = 'CrawlConfigError'
    this.errors = errors
  }
}

type NumericKey =
  | 'maxDepth'
  | 'maxPages'
  | 'requestDelayMs'
  | 'timeoutMs'
  | 'maxResponseBytes'
  | 'concurrencyPerOrigin'
  | 'maxRetries'
  | 'maxQueueSize'

const NUMERIC_LABELS: Record<NumericKey, string> = {
  maxDepth: 'Maximum depth',
  maxPages: 'Maximum pages',
  requestDelayMs: 'Request delay',
  timeoutMs: 'Request timeout',
  maxResponseBytes: 'Maximum response size',
  concurrencyPerOrigin: 'Concurrent requests per origin',
  maxRetries: 'Retries',
  maxQueueSize: 'Maximum queue size',
}

/** Validates a crawl configuration and resolves seeds and allowed origins. Never throws. */
export function validateCrawlConfig(config: CrawlConfig): ConfigValidation {
  const errors: string[] = []
  const warnings: string[] = []

  const authorization = config.authorization
  if (!authorization || authorization.confirmed !== true) {
    errors.push('Confirm that you are authorized to crawl these sites before starting.')
  } else if (!['owner', 'written-permission', 'terms-reviewed'].includes(authorization.basis)) {
    errors.push('Choose the basis on which you are authorized to crawl.')
  }

  const seeds: string[] = []
  const origins = new Set<string>()
  if (config.seedUrls.length < CONFIG_LIMITS.seedUrls.min) errors.push('Add at least one seed URL.')
  if (config.seedUrls.length > CONFIG_LIMITS.seedUrls.max) {
    errors.push(`Use at most ${CONFIG_LIMITS.seedUrls.max} seed URLs.`)
  }
  config.seedUrls.slice(0, CONFIG_LIMITS.seedUrls.max).forEach((seed, index) => {
    const parsed = parseSeedUrl(seed)
    if (!parsed.ok) {
      errors.push(`Seed URL ${index + 1}: ${parsed.error}`)
      return
    }
    if (!seeds.includes(parsed.normalized)) seeds.push(parsed.normalized)
    origins.add(parsed.url.origin)
  })

  if (config.additionalOrigins.length > CONFIG_LIMITS.additionalOrigins.max) {
    errors.push(`Use at most ${CONFIG_LIMITS.additionalOrigins.max} additional origins.`)
  }
  config.additionalOrigins.slice(0, CONFIG_LIMITS.additionalOrigins.max).forEach((entry, index) => {
    const parsed = parseOrigin(entry)
    if (!parsed.ok) errors.push(`Additional origin ${index + 1}: ${parsed.error}`)
    else origins.add(parsed.origin)
  })

  for (const key of Object.keys(NUMERIC_LABELS) as NumericKey[]) {
    const value = config[key]
    const { min, max } = CONFIG_LIMITS[key]
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      errors.push(`${NUMERIC_LABELS[key]} must be a whole number from ${min} to ${max}.`)
    }
  }

  if (typeof config.respectRobots !== 'boolean') errors.push('Respect robots.txt must be true or false.')
  if (config.respectRobots === false && authorization?.basis === 'terms-reviewed') {
    errors.push(
      'Ignoring robots.txt is only allowed for sites you own or have written permission to crawl.',
    )
  }

  const allowedOrigins = [...origins]
  const nonLocal = allowedOrigins.filter((origin) => classifyHost(new URL(origin).hostname) !== 'loopback')
  if (nonLocal.length > 0 && config.requestDelayMs < MIN_DELAY_NON_LOCAL_MS && Number.isFinite(config.requestDelayMs)) {
    errors.push(`Request delay must be at least ${MIN_DELAY_NON_LOCAL_MS} ms for sites that are not on this computer.`)
  }

  warnings.push(...localAddressWarnings(allowedOrigins))

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, config: { ...config, seeds, allowedOrigins }, warnings }
}

/** Convenience wrapper that throws a CrawlConfigError listing every problem. */
export function resolveCrawlConfig(config: CrawlConfig): ResolvedCrawlConfig {
  const result = validateCrawlConfig(config)
  if (!result.ok) throw new CrawlConfigError(result.errors)
  return result.config
}

/** Advice for origins that are on this computer or a private network. Not a security control. */
export function localAddressWarnings(origins: string[]): string[] {
  const warnings: string[] = []
  for (const origin of origins) {
    if (classifyHost(new URL(origin).hostname) === 'public') continue
    warnings.push(
      `${origin} is a local or private-network address. Browser code cannot see where a host name really points ` +
        '(for example DNS rebinding), so only crawl addresses you trust.',
    )
  }
  return warnings
}

/** The origins named by the seed URLs and additional origins that parse; invalid entries are skipped. */
export function originsOf(config: Pick<CrawlConfig, 'seedUrls' | 'additionalOrigins'>): string[] {
  const origins = new Set<string>()
  for (const seed of config.seedUrls) {
    const parsed = parseSeedUrl(seed)
    if (parsed.ok) origins.add(parsed.url.origin)
  }
  for (const entry of config.additionalOrigins) {
    const parsed = parseOrigin(entry)
    if (parsed.ok) origins.add(parsed.origin)
  }
  return [...origins]
}
