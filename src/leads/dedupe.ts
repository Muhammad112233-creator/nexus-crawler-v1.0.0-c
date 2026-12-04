import { isPlaceholderEmail } from '@/extraction/normalize'
import type { ExtractedRecord, SocialLink } from '@/extraction/types'
import { leadHaystack, scoreRelevance, type KeywordSet } from '@/leads/keywords'
import { canonicalPhone, hostOf, namesCompatible, phoneKey } from '@/leads/match'
import { autoVerification, missingFields, qualityScore } from '@/leads/score'
import { findSuppression } from '@/leads/suppression'
import {
  MAX_EMAILS_PER_LEAD,
  MAX_LEADS,
  MAX_PHONES_PER_LEAD,
  MAX_SOCIALS_PER_LEAD,
  MAX_SOURCES_PER_LEAD,
  type Lead,
  type LeadSource,
  type Suppression,
} from '@/leads/types'

/**
 * Turns extracted page records into de-duplicated leads.
 *
 * Two leads are the same business when they share a strong key: an email, a phone number (in any
 * written form, see canonicalPhone), a social profile, a website the page declared, or the same source page.
 * Collision safeguards:
 * - the website a page merely sits on (directory sites!) is never a key,
 * - placeholder emails (example.com and similar) are never a key,
 * - when both leads have a name and the names clearly differ, they are NOT merged; they are flagged as
 *   possible duplicates for the person to decide (for example, two businesses behind one switchboard).
 */

export interface IngestOptions {
  keywords: KeywordSet
  /** Default country calling code digits, for example "92". Empty when none is set. */
  callingCode: string
  suppressions: readonly Suppression[]
  maxLeads?: number
}

export interface IngestStats {
  added: number
  /** Records that were folded into a lead that already existed. */
  merged: number
  skippedSuppressed: number
  /** Records dropped because the lead limit was reached. */
  skippedFull: number
  flaggedPossibleDuplicates: number
}

export const EMPTY_INGEST_STATS: IngestStats = { added: 0, merged: 0, skippedSuppressed: 0, skippedFull: 0, flaggedPossibleDuplicates: 0 }

const uniq = <T>(items: T[], key: (item: T) => string, max: number): T[] => {
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const k = key(item)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(item)
    if (out.length >= max) break
  }
  return out
}

/** Recomputes everything derived from a lead's own fields. Human decisions are left alone. */
export function finalizeLead(lead: Lead, keywords: KeywordSet): Lead {
  const missing = missingFields(lead)
  const auto = autoVerification(lead)
  return {
    ...lead,
    missing,
    quality: qualityScore(missing),
    relevance: scoreRelevance(leadHaystack(lead), keywords),
    verification: lead.verification === 'manually-verified' ? 'manually-verified' : auto,
  }
}

export function recordToLead(record: ExtractedRecord, options: Pick<IngestOptions, 'keywords' | 'callingCode'>): Lead {
  const { fields } = record
  const emails = uniq(fields.emails.map((item) => item.value), (value) => value, MAX_EMAILS_PER_LEAD)
  const phones = uniq(fields.phones.map((item) => canonicalPhone(item.value, options.callingCode)), (value) => value, MAX_PHONES_PER_LEAD)
  const socials = uniq<SocialLink>(fields.socials.map((item) => item.value), (value) => value.url, MAX_SOCIALS_PER_LEAD)
  const lead: Lead = {
    id: `lead-${record.id}`,
    name: fields.name?.value ?? null,
    website: fields.website?.value ?? null,
    websiteInferred: fields.website?.from === 'page-url',
    emails,
    phones,
    socials,
    country: fields.country?.value ?? null,
    city: fields.city?.value ?? null,
    industry: fields.industry?.value ?? null,
    description: fields.description?.value ?? null,
    language: fields.language,
    custom: Object.fromEntries(Object.entries(record.custom).map(([column, values]) => [column, [...values]])),
    sources: [{ url: record.sourceUrl, foundAt: record.extractedAt }],
    firstSeenAt: record.extractedAt,
    lastSeenAt: record.extractedAt,
    missing: [],
    quality: 0,
    relevance: { score: null, label: 'unscored', matched: [], excludedBy: [] },
    verification: 'unverified',
    review: 'new',
    notes: '',
    consentNote: '',
    possibleDuplicates: [],
  }
  return finalizeLead(lead, options.keywords)
}

/** Keys that identify a lead. See the collision safeguards above. */
export function leadKeys(lead: Lead): string[] {
  const keys: string[] = []
  for (const email of lead.emails) if (!isPlaceholderEmail(email)) keys.push(`e:${email}`)
  for (const phone of lead.phones) keys.push(`p:${phoneKey(phone)}`)
  for (const social of lead.socials) keys.push(`s:${social.url.replace(/\/$/, '').toLowerCase()}`)
  if (lead.website !== null && !lead.websiteInferred) {
    const host = hostOf(lead.website)
    if (host !== null) keys.push(`w:${host}`)
  }
  for (const source of lead.sources) keys.push(`u:${source.url}`)
  return keys
}

const reviewRank = { new: 0, reviewed: 1, approved: 2, rejected: 2 } as const

/** Merges `incoming` into `base`. Existing values win; gaps are filled; lists are united. */
export function mergeLeads(base: Lead, incoming: Lead, keywords: KeywordSet): Lead {
  const sources: LeadSource[] = [...base.sources]
  for (const source of incoming.sources) {
    const index = sources.findIndex((existing) => existing.url === source.url)
    const current = sources[index]
    if (current) sources[index] = { url: source.url, foundAt: Math.max(current.foundAt, source.foundAt) }
    else sources.push(source)
  }
  const custom: Record<string, string[]> = {}
  for (const [column, values] of [...Object.entries(base.custom), ...Object.entries(incoming.custom)]) {
    custom[column] = uniq([...(custom[column] ?? []), ...values], (value) => value, 20)
  }
  const keepWebsiteOfIncoming = base.website === null || (base.websiteInferred && !incoming.websiteInferred && incoming.website !== null)
  const merged: Lead = {
    ...base,
    name: base.name ?? incoming.name,
    website: keepWebsiteOfIncoming ? incoming.website : base.website,
    websiteInferred: keepWebsiteOfIncoming ? incoming.websiteInferred : base.websiteInferred,
    emails: uniq([...base.emails, ...incoming.emails], (value) => value, MAX_EMAILS_PER_LEAD),
    phones: uniq([...base.phones, ...incoming.phones], (value) => value, MAX_PHONES_PER_LEAD),
    socials: uniq([...base.socials, ...incoming.socials], (value) => value.url, MAX_SOCIALS_PER_LEAD),
    country: base.country ?? incoming.country,
    city: base.city ?? incoming.city,
    industry: base.industry ?? incoming.industry,
    description: base.description ?? incoming.description,
    language: base.language ?? incoming.language,
    custom,
    sources: sources.slice(0, MAX_SOURCES_PER_LEAD),
    firstSeenAt: Math.min(base.firstSeenAt, incoming.firstSeenAt),
    lastSeenAt: Math.max(base.lastSeenAt, incoming.lastSeenAt),
    review: reviewRank[incoming.review] > reviewRank[base.review] ? incoming.review : base.review,
    verification: base.verification === 'manually-verified' || incoming.verification === 'manually-verified' ? 'manually-verified' : base.verification,
    notes: base.notes !== '' ? base.notes : incoming.notes,
    consentNote: base.consentNote !== '' ? base.consentNote : incoming.consentNote,
    possibleDuplicates: uniq([...base.possibleDuplicates, ...incoming.possibleDuplicates], (id) => id, 10).filter((id) => id !== base.id && id !== incoming.id),
  }
  return finalizeLead(merged, keywords)
}

class KeyIndex {
  private readonly map = new Map<string, Set<string>>()
  add(lead: Lead): void {
    for (const key of leadKeys(lead)) {
      const ids = this.map.get(key)
      if (ids) ids.add(lead.id)
      else this.map.set(key, new Set([lead.id]))
    }
  }
  remove(lead: Lead): void {
    for (const key of leadKeys(lead)) {
      const ids = this.map.get(key)
      ids?.delete(lead.id)
      if (ids?.size === 0) this.map.delete(key)
    }
  }
  find(lead: Lead): Set<string> {
    const found = new Set<string>()
    for (const key of leadKeys(lead)) for (const id of this.map.get(key) ?? []) found.add(id)
    return found
  }
}

/** Adds records to the lead list, merging duplicates. Returns a new list; the input is not changed. */
export function ingestRecords(existing: readonly Lead[], records: readonly ExtractedRecord[], options: IngestOptions): { leads: Lead[]; stats: IngestStats } {
  return ingestLeads(
    existing,
    records.map((record) => recordToLead(record, options)),
    options,
  )
}

/**
 * Same as ingestRecords for leads that already exist as leads, for example from an imported file.
 * Suppressed leads are skipped, duplicates are merged and the lead limit applies.
 */
export function ingestLeads(existing: readonly Lead[], incomingLeads: readonly Lead[], options: IngestOptions): { leads: Lead[]; stats: IngestStats } {
  const limit = options.maxLeads ?? MAX_LEADS
  const byId = new Map<string, Lead>(existing.map((lead) => [lead.id, lead]))
  const order = existing.map((lead) => lead.id)
  const index = new KeyIndex()
  for (const lead of existing) index.add(lead)
  const stats: IngestStats = { ...EMPTY_INGEST_STATS }

  for (const incoming of incomingLeads) {
    if (findSuppression(incoming, options.suppressions) !== null) {
      stats.skippedSuppressed += 1
      continue
    }

    const matches = [...index.find(incoming)].map((id) => byId.get(id)).filter((lead): lead is Lead => lead !== undefined)
    const same = matches.filter((lead) => namesCompatible(lead.name, incoming.name))
    const different = matches.filter((lead) => !namesCompatible(lead.name, incoming.name))

    if (same.length > 0) {
      // Fold every compatible match into the oldest one.
      same.sort((a, b) => a.firstSeenAt - b.firstSeenAt || order.indexOf(a.id) - order.indexOf(b.id))
      const target = same[0] as Lead
      index.remove(target)
      let merged = mergeLeads(target, incoming, options.keywords)
      for (const other of same.slice(1)) {
        index.remove(other)
        byId.delete(other.id)
        order.splice(order.indexOf(other.id), 1)
        merged = mergeLeads(merged, other, options.keywords)
      }
      byId.set(merged.id, merged)
      index.add(merged)
      stats.merged += 1
      for (const other of different) flag(byId, merged.id, other.id, stats)
      continue
    }

    if (byId.size >= limit) {
      stats.skippedFull += 1
      continue
    }
    // An imported lead can carry an id that is already used by a different lead: give it a fresh one.
    const lead = byId.has(incoming.id) ? { ...incoming, id: `${incoming.id}-${byId.size}` } : incoming
    byId.set(lead.id, lead)
    order.push(lead.id)
    index.add(lead)
    stats.added += 1
    for (const other of different) flag(byId, lead.id, other.id, stats)
  }

  const known = new Set(byId.keys())
  const leads = order
    .map((id) => byId.get(id))
    .filter((lead): lead is Lead => lead !== undefined)
    .map((lead) => (lead.possibleDuplicates.every((id) => known.has(id)) ? lead : { ...lead, possibleDuplicates: lead.possibleDuplicates.filter((id) => known.has(id)) }))
  return { leads, stats }
}

function flag(byId: Map<string, Lead>, a: string, b: string, stats: IngestStats): void {
  const first = byId.get(a)
  const second = byId.get(b)
  if (!first || !second || a === b) return
  let changed = false
  if (!first.possibleDuplicates.includes(b) && first.possibleDuplicates.length < 10) {
    byId.set(a, { ...first, possibleDuplicates: [...first.possibleDuplicates, b] })
    changed = true
  }
  if (!second.possibleDuplicates.includes(a) && second.possibleDuplicates.length < 10) {
    byId.set(b, { ...second, possibleDuplicates: [...second.possibleDuplicates, a] })
    changed = true
  }
  if (changed) stats.flaggedPossibleDuplicates += 1
}
