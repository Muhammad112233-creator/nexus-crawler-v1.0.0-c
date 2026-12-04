import type { Lead, RelevanceLabel, ReviewStatus, VerificationStatus } from '@/leads/types'
import type { SocialPlatform } from '@/extraction/types'
import { PLATFORM_LABELS, platformOfUrl } from '@/discovery/platforms'
import { countryBubbles, locateCountry, type CountryBubble } from '@/analytics/geo'

export interface Bucket {
  label: string
  count: number
}

export const UNKNOWN = 'Not stated'

/** Counts by a label, largest first. `limit` folds the tail into one "Other" row. */
export function countBy<T>(items: readonly T[], key: (item: T) => string | null | undefined, limit = Infinity): Bucket[] {
  const map = new Map<string, number>()
  for (const item of items) {
    const label = (key(item) ?? '').trim() || UNKNOWN
    map.set(label, (map.get(label) ?? 0) + 1)
  }
  const all = [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  if (all.length <= limit) return all
  const head = all.slice(0, limit - 1)
  const other = all.slice(limit - 1).reduce((sum, bucket) => sum + bucket.count, 0)
  return [...head, { label: 'Other', count: other }]
}

/** Where the first page that described the lead lives: a social platform, or an ordinary web page. */
export function sourceKind(lead: Lead): string {
  const first = [...lead.sources].sort((a, b) => a.foundAt - b.foundAt)[0]
  const platform = first ? platformOfUrl(first.url) : null
  return platform ? PLATFORM_LABELS[platform] : 'Web page'
}

export function sourceHost(lead: Lead): string {
  const first = [...lead.sources].sort((a, b) => a.foundAt - b.foundAt)[0]
  try {
    return first ? new URL(first.url).host : UNKNOWN
  } catch {
    return UNKNOWN
  }
}

export interface LeadSummary {
  total: number
  byCountry: Bucket[]
  byCity: Bucket[]
  byIndustry: Bucket[]
  bySourceKind: Bucket[]
  bySourceHost: Bucket[]
  /** Leads that list a profile on each platform. A lead can be counted for several platforms. */
  socialPresence: Bucket[]
  relevance: Record<RelevanceLabel, number>
  verification: Record<VerificationStatus, number>
  review: Record<ReviewStatus, number>
  withEmail: number
  withPhone: number
  withWebsite: number
  averageQuality: number | null
  map: { bubbles: CountryBubble[]; notPlaced: number; noCountry: number }
}

export function summarizeLeads(leads: readonly Lead[]): LeadSummary {
  const relevance: Record<RelevanceLabel, number> = { unscored: 0, relevant: 0, possible: 0, irrelevant: 0, excluded: 0 }
  const verification: Record<VerificationStatus, number> = { unverified: 0, 'format-checked': 0, 'manually-verified': 0 }
  const review: Record<ReviewStatus, number> = { new: 0, reviewed: 0, approved: 0, rejected: 0 }
  const social = new Map<SocialPlatform, number>()
  let withEmail = 0
  let withPhone = 0
  let withWebsite = 0
  let quality = 0
  for (const lead of leads) {
    relevance[lead.relevance.label] += 1
    verification[lead.verification] += 1
    review[lead.review] += 1
    if (lead.emails.length > 0) withEmail += 1
    if (lead.phones.length > 0) withPhone += 1
    if (lead.website !== null && !lead.websiteInferred) withWebsite += 1
    quality += lead.quality
    for (const platform of new Set(lead.socials.map((link) => link.platform))) social.set(platform, (social.get(platform) ?? 0) + 1)
  }
  return {
    total: leads.length,
    // The country shown in tables is the standard name when recognised, so "UK" and "United Kingdom" are one row.
    byCountry: countBy(leads, (lead) => (lead.country ? (locateCountry(lead.country)?.name ?? lead.country) : null), 12),
    byCity: countBy(leads, (lead) => lead.city, 12),
    byIndustry: countBy(leads, (lead) => lead.industry, 12),
    bySourceKind: countBy(leads, sourceKind),
    bySourceHost: countBy(leads, sourceHost, 10),
    socialPresence: [...social.entries()].map(([platform, count]) => ({ label: PLATFORM_LABELS[platform], count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    relevance,
    verification,
    review,
    withEmail,
    withPhone,
    withWebsite,
    averageQuality: leads.length === 0 ? null : Math.round(quality / leads.length),
    map: countryBubbles(leads.map((lead) => lead.country)),
  }
}
