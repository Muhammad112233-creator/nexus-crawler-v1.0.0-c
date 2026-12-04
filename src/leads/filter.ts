import type { FieldKey } from '@/extraction/types'
import type { Lead, RelevanceLabel, ReviewStatus, VerificationStatus } from '@/leads/types'

export interface LeadFilter {
  query: string
  review: ReviewStatus | 'all'
  verification: VerificationStatus | 'all'
  relevance: RelevanceLabel | 'all'
  minQuality: number
  missing: FieldKey | 'any'
  duplicatesOnly: boolean
  country: string | 'all'
}

export const DEFAULT_FILTER: LeadFilter = {
  query: '',
  review: 'all',
  verification: 'all',
  relevance: 'all',
  minQuality: 0,
  missing: 'any',
  duplicatesOnly: false,
  country: 'all',
}

export type LeadSort = 'quality' | 'relevance' | 'newest' | 'name'

export const SORT_LABELS: Record<LeadSort, string> = {
  quality: 'Completeness (high first)',
  relevance: 'Relevance (high first)',
  newest: 'Newest first',
  name: 'Name (A to Z)',
}

function searchText(lead: Lead): string {
  return [
    lead.name,
    lead.website,
    lead.industry,
    lead.city,
    lead.country,
    lead.description,
    ...lead.emails,
    ...lead.phones,
    ...lead.sources.map((source) => source.url),
    ...lead.relevance.matched,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

export function filterLeads(leads: readonly Lead[], filter: LeadFilter): Lead[] {
  const terms = filter.query.toLowerCase().split(/\s+/).filter(Boolean)
  return leads.filter((lead) => {
    if (filter.review !== 'all' && lead.review !== filter.review) return false
    if (filter.verification !== 'all' && lead.verification !== filter.verification) return false
    if (filter.relevance !== 'all' && lead.relevance.label !== filter.relevance) return false
    if (lead.quality < filter.minQuality) return false
    if (filter.missing !== 'any' && !lead.missing.includes(filter.missing)) return false
    if (filter.duplicatesOnly && lead.possibleDuplicates.length === 0) return false
    if (filter.country !== 'all' && (lead.country ?? '') !== filter.country) return false
    if (terms.length > 0) {
      const text = searchText(lead)
      if (!terms.every((term) => text.includes(term))) return false
    }
    return true
  })
}

export function sortLeads(leads: readonly Lead[], sort: LeadSort): Lead[] {
  const copy = [...leads]
  const byName = (a: Lead, b: Lead): number => {
    if (a.name === null && b.name === null) return 0
    if (a.name === null) return 1
    if (b.name === null) return -1
    return a.name.localeCompare(b.name)
  }
  switch (sort) {
    case 'quality':
      return copy.sort((a, b) => b.quality - a.quality || byName(a, b))
    case 'relevance':
      return copy.sort((a, b) => (b.relevance.score ?? -1) - (a.relevance.score ?? -1) || b.quality - a.quality)
    case 'newest':
      return copy.sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    case 'name':
      return copy.sort(byName)
  }
}

export interface LeadSummary {
  total: number
  relevant: number
  complete: number
  needsReview: number
  possibleDuplicates: number
  verifiedByYou: number
  formatChecked: number
  withoutContact: number
}

export const COMPLETE_QUALITY = 70

export function summarize(leads: readonly Lead[]): LeadSummary {
  const summary: LeadSummary = { total: leads.length, relevant: 0, complete: 0, needsReview: 0, possibleDuplicates: 0, verifiedByYou: 0, formatChecked: 0, withoutContact: 0 }
  for (const lead of leads) {
    if (lead.relevance.label === 'relevant') summary.relevant += 1
    if (lead.quality >= COMPLETE_QUALITY) summary.complete += 1
    if (lead.review === 'new') summary.needsReview += 1
    if (lead.possibleDuplicates.length > 0) summary.possibleDuplicates += 1
    if (lead.verification === 'manually-verified') summary.verifiedByYou += 1
    if (lead.verification === 'format-checked') summary.formatChecked += 1
    if (lead.emails.length === 0 && lead.phones.length === 0) summary.withoutContact += 1
  }
  return summary
}

/** Distinct countries present, sorted, for the filter list. */
export function countriesOf(leads: readonly Lead[]): string[] {
  return [...new Set(leads.map((lead) => lead.country).filter((country): country is string => !!country))].sort((a, b) => a.localeCompare(b))
}
