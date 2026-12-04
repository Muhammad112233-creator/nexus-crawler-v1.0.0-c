import { cleanText } from '@/extraction/normalize'
import { tokenize } from '@/leads/match'
import type { Lead, Relevance } from '@/leads/types'

/**
 * Keyword relevance. Keywords never change what is collected; they only score what was collected,
 * so a lead can be judged "relevant" or "excluded" without being thrown away.
 */

export interface KeywordSet {
  /** Core terms. A match means the lead is probably what you are looking for. */
  primary: string[]
  /** Supporting terms. They add to the score but cannot make a lead relevant alone. */
  secondary: string[]
  /** Phrases that must appear exactly as written, word for word. */
  exact: string[]
  /** Any match excludes the lead from the relevant group. */
  negative: string[]
}

export const EMPTY_KEYWORDS: KeywordSet = { primary: [], secondary: [], exact: [], negative: [] }
export const MAX_KEYWORDS_PER_LIST = 30
export const MAX_KEYWORD_LENGTH = 60

/** Splits a text box (one per line, or separated by commas or semicolons) into clean, unique keywords. */
export function parseKeywordList(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const piece of text.split(/[\n,;،]+/)) {
    const keyword = cleanText(piece, MAX_KEYWORD_LENGTH)
    const key = keyword.toLowerCase()
    if (keyword === '' || seen.has(key)) continue
    seen.add(key)
    out.push(keyword)
    if (out.length >= MAX_KEYWORDS_PER_LIST) break
  }
  return out
}

/** Re-validates stored or imported keywords. Anything unexpected is dropped. */
export function normalizeKeywordSet(raw: unknown): KeywordSet {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const list = (value: unknown): string[] => (Array.isArray(value) ? parseKeywordList(value.filter((item) => typeof item === 'string').join('\n')) : [])
  return { primary: list(source.primary), secondary: list(source.secondary), exact: list(source.exact), negative: list(source.negative) }
}

export function hasPositiveKeywords(set: KeywordSet): boolean {
  return set.primary.length + set.secondary.length + set.exact.length > 0
}

export function hasAnyKeywords(set: KeywordSet): boolean {
  return hasPositiveKeywords(set) || set.negative.length > 0
}

/** Light plural folding so "agents" matches "agent". */
function stem(token: string): string {
  return token.length > 3 && token.endsWith('s') ? token.slice(0, -1) : token
}

const words = (text: string): string[] => tokenize(text).map(stem)

/** Text a lead is scored on: what it says about itself. Contact details are not part of it. */
export function leadHaystack(lead: Pick<Lead, 'name' | 'industry' | 'description' | 'city' | 'country' | 'website' | 'custom'>): string {
  const host = lead.website ? lead.website.replace(/^https?:\/\//, '') : ''
  const custom = Object.values(lead.custom).flat().join(' ')
  return [lead.name, lead.industry, lead.description, lead.city, lead.country, host, custom].filter(Boolean).join(' \n ')
}

const NOT_SCORED: Relevance = { score: null, label: 'unscored', matched: [], excludedBy: [] }

/**
 * Score from 0 to 100:
 * - primary: the first match gives 50, each further one 10 (up to 20 more)
 * - exact phrase: 20 each, up to 40
 * - secondary: 10 each, up to 30
 * 50 or more is "relevant", anything above 0 is "possible". A negative keyword gives "excluded" with score 0.
 */
export function scoreRelevance(haystack: string, keywords: KeywordSet): Relevance {
  const tokens = words(haystack)
  const tokenSet = new Set(tokens)
  const phrase = ` ${tokens.join(' ')} `

  const allTokens = (keyword: string): boolean => {
    const needed = words(keyword)
    return needed.length > 0 && needed.every((token) => tokenSet.has(token))
  }
  const exactPhrase = (keyword: string): boolean => {
    const needed = words(keyword)
    return needed.length > 0 && phrase.includes(` ${needed.join(' ')} `)
  }

  const excludedBy = keywords.negative.filter(allTokens)
  if (excludedBy.length > 0) return { score: 0, label: 'excluded', matched: [], excludedBy }
  if (!hasPositiveKeywords(keywords)) return NOT_SCORED

  const primary = keywords.primary.filter(allTokens)
  const exact = keywords.exact.filter(exactPhrase)
  const secondary = keywords.secondary.filter(allTokens)

  let score = 0
  if (primary.length > 0) score += 50 + Math.min(20, (primary.length - 1) * 10)
  score += Math.min(40, exact.length * 20)
  score += Math.min(30, secondary.length * 10)
  score = Math.min(100, score)

  const label = score >= 50 ? 'relevant' : score > 0 ? 'possible' : 'irrelevant'
  return { score, label, matched: [...primary, ...exact, ...secondary], excludedBy: [] }
}
