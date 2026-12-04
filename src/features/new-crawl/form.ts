import { DEFAULT_CRAWL_SETTINGS } from '@/crawler/config'
import type { AuthorizationBasis, CrawlConfig } from '@/crawler/types'

/** Everything the New Crawl form holds, as the strings and numbers the user typed. */
export interface CrawlFormValues {
  seedsText: string
  originsText: string
  maxDepth: string
  maxPages: string
  requestDelayMs: string
  timeoutSeconds: string
  maxResponseMiB: string
  concurrencyPerOrigin: string
  maxRetries: string
  respectRobots: boolean
  authorized: boolean
  basis: AuthorizationBasis
  notes: string
}

export const DEFAULT_FORM_VALUES: CrawlFormValues = {
  seedsText: '',
  originsText: '',
  maxDepth: String(DEFAULT_CRAWL_SETTINGS.maxDepth),
  maxPages: String(DEFAULT_CRAWL_SETTINGS.maxPages),
  requestDelayMs: String(DEFAULT_CRAWL_SETTINGS.requestDelayMs),
  timeoutSeconds: String(DEFAULT_CRAWL_SETTINGS.timeoutMs / 1000),
  maxResponseMiB: String(DEFAULT_CRAWL_SETTINGS.maxResponseBytes / (1024 * 1024)),
  concurrencyPerOrigin: String(DEFAULT_CRAWL_SETTINGS.concurrencyPerOrigin),
  maxRetries: String(DEFAULT_CRAWL_SETTINGS.maxRetries),
  respectRobots: true,
  authorized: false,
  basis: 'terms-reviewed',
  notes: '',
}

export const FIXTURE_SEED = 'http://localhost:4400/'

export const BASIS_OPTIONS: ReadonlyArray<{ value: AuthorizationBasis; label: string; description: string }> = [
  { value: 'owner', label: 'I own or operate this site', description: 'You may choose to ignore robots.txt for your own site.' },
  {
    value: 'written-permission',
    label: 'I have written permission',
    description: 'Keep the permission on file. You may choose to ignore robots.txt.',
  },
  {
    value: 'terms-reviewed',
    label: 'Public site whose terms allow automation',
    description: 'robots.txt is always obeyed on this basis.',
  },
]

/** One entry per non-empty line; commas and surrounding spaces are not separators. */
export function splitLines(text: string): string[] {
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
}

/** A blank or malformed number becomes NaN so validation reports it instead of silently using a default. */
function toNumber(text: string): number {
  const trimmed = text.trim()
  return trimmed === '' ? Number.NaN : Number(trimmed)
}

/** Converts form text into a CrawlConfig. It never throws; validateCrawlConfig reports problems. */
export function formToConfig(values: CrawlFormValues, now: number = Date.now()): CrawlConfig {
  const notes = values.notes.trim()
  return {
    seedUrls: splitLines(values.seedsText),
    additionalOrigins: splitLines(values.originsText),
    maxDepth: toNumber(values.maxDepth),
    maxPages: toNumber(values.maxPages),
    requestDelayMs: toNumber(values.requestDelayMs),
    timeoutMs: Math.round(toNumber(values.timeoutSeconds) * 1000),
    maxResponseBytes: Math.round(toNumber(values.maxResponseMiB) * 1024 * 1024),
    concurrencyPerOrigin: toNumber(values.concurrencyPerOrigin),
    respectRobots: values.respectRobots,
    maxRetries: toNumber(values.maxRetries),
    maxQueueSize: DEFAULT_CRAWL_SETTINGS.maxQueueSize,
    authorization: {
      confirmed: values.authorized,
      basis: values.basis,
      confirmedAt: now,
      ...(notes !== '' ? { notes: notes.slice(0, 500) } : {}),
    },
  }
}

/** Robots.txt can only be ignored for sites the user owns or has written permission for. */
export function canIgnoreRobots(basis: AuthorizationBasis): boolean {
  return basis === 'owner' || basis === 'written-permission'
}
