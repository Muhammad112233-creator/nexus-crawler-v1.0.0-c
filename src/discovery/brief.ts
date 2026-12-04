import { cleanText } from '@/extraction/normalize'
import { EMPTY_KEYWORDS, normalizeKeywordSet, type KeywordSet } from '@/leads/keywords'
import { ENGINES, SOURCE_IDS, type Engine } from '@/discovery/sources'

/**
 * A search brief: what you are looking for and where. It is a plan. Saving or building links from it
 * searches nothing; it only records your intent and produces links you can open.
 */

export type Scope = 'worldwide' | 'country' | 'region'

export interface DiscoveryBrief {
  keywords: KeywordSet
  scope: Scope
  country: string
  city: string
  region: string
  /** Language of the pages you want, as free text ("English", "Urdu"). */
  language: string
  category: string
  sources: string[]
  engine: Engine
  /** Upper bound for the crawl that follows: pages fetched. */
  maxResults: number
  maxDepth: number
  requestDelayMs: number
}

export const LIMITS = {
  maxResults: { min: 1, max: 2000 },
  maxDepth: { min: 0, max: 5 },
  requestDelayMs: { min: 500, max: 60000 },
} as const

export const DEFAULT_BRIEF: DiscoveryBrief = {
  keywords: EMPTY_KEYWORDS,
  scope: 'worldwide',
  country: '',
  city: '',
  region: '',
  language: '',
  category: '',
  sources: ['websites', 'google'],
  engine: 'google',
  maxResults: 100,
  maxDepth: 2,
  requestDelayMs: 1000,
}

const clampInt = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback
}

const text = (value: unknown, max = 80): string => (typeof value === 'string' ? cleanText(value, max) : '')

/** Re-validates a brief from storage or from a form. Anything unexpected falls back to a safe default. */
export function normalizeBrief(raw: unknown): DiscoveryBrief {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const sources = Array.isArray(source.sources)
    ? [...new Set(source.sources.filter((id): id is string => typeof id === 'string' && SOURCE_IDS.includes(id)))]
    : DEFAULT_BRIEF.sources
  const scope: Scope = source.scope === 'country' || source.scope === 'region' ? source.scope : 'worldwide'
  return {
    keywords: normalizeKeywordSet(source.keywords),
    scope,
    country: text(source.country),
    city: text(source.city),
    region: text(source.region),
    language: text(source.language, 40),
    category: text(source.category),
    sources,
    engine: (ENGINES as readonly string[]).includes(source.engine as string) ? (source.engine as Engine) : DEFAULT_BRIEF.engine,
    maxResults: clampInt(source.maxResults, LIMITS.maxResults.min, LIMITS.maxResults.max, DEFAULT_BRIEF.maxResults),
    maxDepth: clampInt(source.maxDepth, LIMITS.maxDepth.min, LIMITS.maxDepth.max, DEFAULT_BRIEF.maxDepth),
    requestDelayMs: clampInt(source.requestDelayMs, LIMITS.requestDelayMs.min, LIMITS.requestDelayMs.max, DEFAULT_BRIEF.requestDelayMs),
  }
}

export function hasSearchTerms(brief: DiscoveryBrief): boolean {
  const k = brief.keywords
  return k.primary.length + k.secondary.length + k.exact.length > 0
}

/** The place text used in searches, from the scope. Worldwide adds none. */
export function placeText(brief: DiscoveryBrief): string {
  if (brief.scope === 'worldwide') return ''
  const parts = brief.scope === 'region' ? [brief.region, brief.country] : [brief.city, brief.country]
  return parts.filter((part) => part !== '').join(' ')
}

/** A short title for the history list. */
export function briefTitle(brief: DiscoveryBrief): string {
  const k = brief.keywords
  const terms = [...k.primary, ...k.exact, ...k.secondary].slice(0, 3).join(', ') || 'No keywords'
  const place = placeText(brief)
  return place === '' ? `${terms} (worldwide)` : `${terms} in ${place}`
}
