import type { KeywordSet } from '@/leads/keywords'
import type { Lead } from '@/leads/types'

export type KeywordKind = 'primary' | 'secondary' | 'exact' | 'negative'

export interface KeywordStat {
  keyword: string
  kind: KeywordKind
  /** Leads that matched this keyword (negative: leads it excluded). */
  leads: number
}

export interface KeywordStats {
  stats: KeywordStat[]
  /** Leads with no keyword match and no exclusion. */
  noMatch: number
  /** True when no keywords are set, so nothing could be counted. */
  empty: boolean
}

/** How many leads each keyword matched, from the relevance the scorer already stored on each lead. */
export function keywordStats(leads: readonly Lead[], keywords: KeywordSet): KeywordStats {
  const kinds: KeywordKind[] = ['primary', 'exact', 'secondary', 'negative']
  const stats: KeywordStat[] = []
  for (const kind of kinds) {
    for (const keyword of keywords[kind]) {
      const key = keyword.toLowerCase()
      const matches = leads.filter((lead) =>
        (kind === 'negative' ? lead.relevance.excludedBy : lead.relevance.matched).some((found) => found.toLowerCase() === key),
      ).length
      stats.push({ keyword, kind, leads: matches })
    }
  }
  const noMatch = leads.filter((lead) => lead.relevance.matched.length === 0 && lead.relevance.excludedBy.length === 0).length
  return { stats, noMatch, empty: stats.length === 0 }
}
