import type { SocialPlatform } from '@/extraction/types'
import { PLATFORM_LABELS, PLATFORM_SEARCH_SITE, SOCIAL_PLATFORMS } from '@/discovery/platforms'

/**
 * Every place a search could look, and what this app can honestly do with it.
 *
 * - crawlable:  the crawler can read it, but only pages you are authorized to crawl, that allow it in robots.txt,
 *               and that send CORS headers. Many sites do not, and then the browser blocks the read.
 * - import-only: you bring the data (a list of URLs); nothing is searched.
 * - link-only:  the app builds a search link that you open yourself in a new tab. The app never fetches the result,
 *               so it never claims to have searched there and nothing found there is imported automatically.
 */
export type SourceAccess = 'crawlable' | 'import-only' | 'link-only'

export type SourceGroup = 'web' | 'search-engine' | 'social'

export interface SourceInfo {
  id: string
  label: string
  group: SourceGroup
  access: SourceAccess
  /** Plain explanation of why, shown next to the source. */
  reason: string
  /** For social sources: the platform, used to build a `site:` search. */
  platform?: SocialPlatform
}

export const ACCESS_LABELS: Record<SourceAccess, string> = {
  crawlable: 'Can be crawled, with limits',
  'import-only': 'You supply the data',
  'link-only': 'Search link only',
}

const SOCIAL_REASON =
  'Needs a login for most content, forbids automated collection in its terms, and sends no CORS headers, so a browser app cannot read it. Its official API needs an approved app and may cost money; this app does not use it. You can open a search link yourself and look.'

const SOCIAL_SOURCES: SourceInfo[] = SOCIAL_PLATFORMS.map((platform) => ({
  id: platform,
  label: PLATFORM_LABELS[platform],
  group: 'social' as const,
  access: 'link-only' as const,
  platform,
  reason: platform === 'youtube'
    ? 'YouTube has an official API with a free quota, but it needs your own API key and project, which this app does not use. A browser cannot read its pages directly. You can open a search link yourself.'
    : SOCIAL_REASON,
}))

export const SOURCES: readonly SourceInfo[] = [
  {
    id: 'websites',
    label: 'Public websites you are authorized to crawl',
    group: 'web',
    access: 'crawlable',
    reason:
      'Use New Crawl. It works only for sites you own or may crawl, that allow it in robots.txt and that send CORS headers. A site without CORS headers is blocked by the browser and the app says so.',
  },
  {
    id: 'directories',
    label: 'Business directories (addresses you provide)',
    group: 'web',
    access: 'crawlable',
    reason:
      'Only when you supply the directory address, its terms and robots.txt allow it and it sends CORS headers. Many directories forbid automated collection; check first. Nothing is searched for you.',
  },
  {
    id: 'datasets',
    label: 'Public datasets and URL lists',
    group: 'web',
    access: 'import-only',
    reason: 'Paste or load a list of web addresses you already have (an open dataset, a spreadsheet column). The app picks out the valid addresses; it does not look anything up.',
  },
  {
    id: 'google',
    label: 'Google (public web index)',
    group: 'search-engine',
    access: 'link-only',
    reason: 'There is no free, browser-readable search API, and automated scraping of results breaks its terms. The app builds a search link that you open yourself.',
  },
  {
    id: 'bing',
    label: 'Bing',
    group: 'search-engine',
    access: 'link-only',
    reason: 'Its search API is paid and results pages cannot be read by a browser app. The app builds a search link that you open yourself.',
  },
  {
    id: 'duckduckgo',
    label: 'DuckDuckGo',
    group: 'search-engine',
    access: 'link-only',
    reason: 'Results pages cannot be read by a browser app and automated scraping is not allowed. The app builds a search link that you open yourself.',
  },
  ...SOCIAL_SOURCES,
]

export const SOURCE_IDS: readonly string[] = SOURCES.map((source) => source.id)

export const sourceById = (id: string): SourceInfo | undefined => SOURCES.find((source) => source.id === id)

export const ENGINES = ['google', 'bing', 'duckduckgo'] as const
export type Engine = (typeof ENGINES)[number]
export const ENGINE_LABELS: Record<Engine, string> = { google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo' }

/** The `site:` filter that limits a web search to a platform. */
export const searchSiteFor = (platform: SocialPlatform): string => PLATFORM_SEARCH_SITE[platform]
