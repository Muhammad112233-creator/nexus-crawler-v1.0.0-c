import { cleanText } from '@/extraction/normalize'
import { hasSearchTerms, placeText, type DiscoveryBrief } from '@/discovery/brief'
import { ENGINE_LABELS, searchSiteFor, sourceById, type Engine } from '@/discovery/sources'

/**
 * Builds web-search links. Nothing here fetches anything: the person opens a link in a new tab and reads
 * the results themselves. That is what makes it honest and free: no API, no scraping, no CORS.
 */

export const MAX_QUERY_LENGTH = 400

/** Search operators are removed from user text so a keyword cannot change the structure of the query. */
function plain(term: string): string {
  return cleanText(term.replace(/["()]/g, ' ').replace(/^[-+]+/, '').replace(/\b(?:site|inurl|intitle|filetype|OR|AND):?/gi, ' '), 60)
}

const quoteIfNeeded = (term: string): string => (/\s/.test(term) ? `"${term}"` : term)

/** The search text for a brief: (primary OR primary) "exact phrase" place category -negative */
export function buildQuery(brief: DiscoveryBrief, site?: string): string {
  const k = brief.keywords
  const primary = k.primary.map(plain).filter(Boolean)
  const exact = k.exact.map(plain).filter(Boolean)
  const parts: string[] = []
  if (primary.length === 1) parts.push(quoteIfNeeded(primary[0] as string))
  else if (primary.length > 1) parts.push(`(${primary.map(quoteIfNeeded).join(' OR ')})`)
  for (const phrase of exact) parts.push(`"${phrase}"`)
  if (primary.length === 0 && exact.length === 0) {
    // Only supporting terms were given: use them so the search is not empty.
    const secondary = k.secondary.map(plain).filter(Boolean)
    if (secondary.length > 0) parts.push(`(${secondary.map(quoteIfNeeded).join(' OR ')})`)
  }
  const place = plain(placeText(brief))
  if (place !== '') parts.push(place)
  const category = plain(brief.category)
  if (category !== '') parts.push(quoteIfNeeded(category))
  if (site) parts.push(`site:${site}`)
  for (const term of k.negative.map(plain).filter(Boolean)) parts.push(`-${quoteIfNeeded(term)}`)
  return cleanText(parts.join(' '), MAX_QUERY_LENGTH)
}

const LANGUAGE_CODES: Record<string, string> = {
  english: 'en', urdu: 'ur', arabic: 'ar', hindi: 'hi', french: 'fr', german: 'de', spanish: 'es', portuguese: 'pt',
  italian: 'it', turkish: 'tr', russian: 'ru', chinese: 'zh', japanese: 'ja', korean: 'ko', indonesian: 'id', bengali: 'bn',
}

/** A two-letter language code from free text, or null when it is not recognised. */
export function languageCode(language: string): string | null {
  const value = language.trim().toLowerCase()
  if (/^[a-z]{2}$/.test(value)) return value
  return LANGUAGE_CODES[value] ?? null
}

export function engineUrl(engine: Engine, query: string, language = ''): string {
  const code = languageCode(language)
  const q = encodeURIComponent(query)
  switch (engine) {
    case 'google':
      return `https://www.google.com/search?q=${q}${code ? `&hl=${code}` : ''}`
    case 'bing':
      return `https://www.bing.com/search?q=${q}`
    case 'duckduckgo':
      return `https://duckduckgo.com/?q=${q}`
  }
}

export interface SearchLink {
  sourceId: string
  label: string
  query: string
  url: string
}

/**
 * One link per selected source that can be reached by a search link. Sources that are not link-only
 * (your own crawl, a URL list) produce no link. The engine for each link is the engine you chose, or the
 * source's own engine when the source is a search engine.
 */
export function buildSearchLinks(brief: DiscoveryBrief): SearchLink[] {
  if (!hasSearchTerms(brief)) return []
  const links: SearchLink[] = []
  for (const id of brief.sources) {
    const source = sourceById(id)
    if (!source || source.access !== 'link-only') continue
    if (source.group === 'search-engine') {
      const engine = id as Engine
      const query = buildQuery(brief)
      links.push({ sourceId: id, label: `${ENGINE_LABELS[engine]}: public web`, query, url: engineUrl(engine, query, brief.language) })
    } else if (source.platform) {
      const query = buildQuery(brief, searchSiteFor(source.platform))
      links.push({ sourceId: id, label: `${source.label} (via ${ENGINE_LABELS[brief.engine]})`, query, url: engineUrl(brief.engine, query, brief.language) })
    }
  }
  return links
}
