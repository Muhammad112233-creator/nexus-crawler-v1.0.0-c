import { normalizeWebUrl } from '@/extraction/normalize'
import { platformOfUrl, PLATFORM_LABELS } from '@/discovery/platforms'
import type { SocialPlatform } from '@/extraction/types'

export const MAX_URL_LIST_CHARS = 1_000_000
export const MAX_LISTED_URLS = 500

export interface UrlListResult {
  /** Addresses a crawl can be started on (still subject to your authorization, robots.txt and CORS). */
  crawlable: string[]
  /** Social-platform addresses: kept for you to open yourself, never sent to the crawler. */
  openYourself: Array<{ url: string; platform: SocialPlatform; label: string }>
  /** Text that looked like an address but was not an http(s) address without credentials. */
  rejected: number
  /** Valid addresses beyond the limit. */
  dropped: number
}

/**
 * Picks web addresses out of pasted text, a CSV column or a JSON file. Only http and https are kept;
 * addresses with a user name or password are refused. Nothing is fetched.
 */
export function extractUrls(input: string): UrlListResult {
  const text = input.slice(0, MAX_URL_LIST_CHARS)
  const candidates = text.match(/[a-z][a-z0-9+.-]{1,20}:\/\/[^\s"'<>,;)\]}]+/gi) ?? []
  const seen = new Set<string>()
  const result: UrlListResult = { crawlable: [], openYourself: [], rejected: 0, dropped: 0 }
  for (const candidate of candidates) {
    const url = normalizeWebUrl(candidate.replace(/[.,:]+$/, ''))
    if (url === null) {
      result.rejected += 1
      continue
    }
    if (seen.has(url)) continue
    seen.add(url)
    if (result.crawlable.length + result.openYourself.length >= MAX_LISTED_URLS) {
      result.dropped += 1
      continue
    }
    const platform = platformOfUrl(url)
    if (platform) result.openYourself.push({ url, platform, label: PLATFORM_LABELS[platform] })
    else result.crawlable.push(url)
  }
  return result
}
