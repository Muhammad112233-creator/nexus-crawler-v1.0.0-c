import {
  cleanText,
  MAX_DESCRIPTION_LENGTH,
  normalizeEmail,
  normalizeWebUrl,
  MAX_VALUE_LENGTH,
} from '@/extraction/normalize'
import { FIELD_KEYS, type FieldKey, type SocialPlatform } from '@/extraction/types'
import { missingFields, qualityScore } from '@/leads/score'
import {
  MAX_EMAILS_PER_LEAD,
  MAX_NOTE_LENGTH,
  MAX_PHONES_PER_LEAD,
  MAX_SOCIALS_PER_LEAD,
  MAX_SOURCES_PER_LEAD,
  REVIEW_STATUSES,
  VERIFICATION_STATUSES,
  type Lead,
  type Relevance,
  type RelevanceLabel,
  type Suppression,
  type SuppressionKind,
} from '@/leads/types'

/**
 * Anything read back from IndexedDB or from an imported file is untrusted: it may come from an older
 * version of the app, a damaged file, or someone editing the database by hand. These functions rebuild a
 * clean value or return null; they never pass unknown fields through.
 */

const PLATFORMS: readonly SocialPlatform[] = ['facebook', 'instagram', 'linkedin', 'x', 'youtube', 'tiktok', 'pinterest', 'reddit']
const RELEVANCE_LABELS: readonly RelevanceLabel[] = ['unscored', 'relevant', 'possible', 'irrelevant', 'excluded']
const SUPPRESSION_KINDS: readonly SuppressionKind[] = ['email', 'phone', 'domain', 'social']

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

function text(value: unknown, max: number = MAX_VALUE_LENGTH): string | null {
  if (typeof value !== 'string') return null
  const cleaned = cleanText(value, max)
  return cleaned === '' ? null : cleaned
}

function list<T>(value: unknown, max: number, pick: (item: unknown) => T | null): T[] {
  if (!Array.isArray(value)) return []
  const out: T[] = []
  for (const item of value.slice(0, max * 2)) {
    const picked = pick(item)
    if (picked !== null) out.push(picked)
    if (out.length >= max) break
  }
  return out
}

const time = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 8.64e15 ? Math.floor(value) : fallback

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback

const PHONE = /^\+?\d{6,15}$/

export function validateLead(raw: unknown, now: number = Date.now()): Lead | null {
  if (!isObject(raw)) return null
  const id = text(raw.id, 120)
  if (id === null || !/^[\w:.-]+$/.test(id)) return null

  const sources = list(raw.sources, MAX_SOURCES_PER_LEAD, (item) => {
    if (!isObject(item)) return null
    const url = typeof item.url === 'string' ? normalizeWebUrl(item.url) : null
    return url === null ? null : { url, foundAt: time(item.foundAt, now) }
  })
  if (sources.length === 0) return null

  const emails = list(raw.emails, MAX_EMAILS_PER_LEAD, (item) => (typeof item === 'string' ? normalizeEmail(item) : null))
  const phones = list(raw.phones, MAX_PHONES_PER_LEAD, (item) => (typeof item === 'string' && PHONE.test(item) ? item : null))
  const socials = list(raw.socials, MAX_SOCIALS_PER_LEAD, (item) => {
    if (!isObject(item) || typeof item.url !== 'string') return null
    const url = normalizeWebUrl(item.url)
    const platform = oneOf<SocialPlatform | ''>(item.platform, [...PLATFORMS, ''], '')
    return url === null || platform === '' ? null : { platform, url }
  })

  const websiteUrl = typeof raw.website === 'string' ? normalizeWebUrl(raw.website) : null
  // Same display form the extractor uses: a bare origin when the path is just "/".
  const website = websiteUrl !== null && new URL(websiteUrl).pathname === '/' && new URL(websiteUrl).search === '' ? new URL(websiteUrl).origin : websiteUrl
  const custom: Record<string, string[]> = {}
  if (isObject(raw.custom)) {
    for (const [column, values] of Object.entries(raw.custom).slice(0, 20)) {
      const name = text(column, 60)
      const cleaned = list(values, 20, (item) => text(item))
      if (name !== null && name !== '__proto__' && cleaned.length > 0) custom[name] = cleaned
    }
  }

  const relevanceRaw = isObject(raw.relevance) ? raw.relevance : {}
  const relevance: Relevance = {
    score: typeof relevanceRaw.score === 'number' && Number.isFinite(relevanceRaw.score) ? Math.max(0, Math.min(100, Math.round(relevanceRaw.score))) : null,
    label: oneOf(relevanceRaw.label, RELEVANCE_LABELS, 'unscored'),
    matched: list(relevanceRaw.matched, 30, (item) => text(item, 60)),
    excludedBy: list(relevanceRaw.excludedBy, 30, (item) => text(item, 60)),
  }

  const base = {
    name: text(raw.name),
    website,
    emails,
    phones,
    socials,
    country: text(raw.country, 100),
    city: text(raw.city, 100),
    industry: text(raw.industry, 200),
    description: text(raw.description, MAX_DESCRIPTION_LENGTH),
  }
  // Derived values are recomputed rather than trusted.
  const missing: FieldKey[] = missingFields(base).filter((key): key is FieldKey => (FIELD_KEYS as readonly string[]).includes(key))
  const firstSeenAt = time(raw.firstSeenAt, Math.min(...sources.map((source) => source.foundAt)))

  return {
    id,
    ...base,
    websiteInferred: raw.websiteInferred === true,
    language: text(raw.language, 20),
    custom,
    sources,
    firstSeenAt,
    lastSeenAt: Math.max(firstSeenAt, time(raw.lastSeenAt, firstSeenAt)),
    missing,
    quality: qualityScore(missing),
    relevance,
    verification: oneOf(raw.verification, VERIFICATION_STATUSES, 'unverified'),
    review: oneOf(raw.review, REVIEW_STATUSES, 'new'),
    notes: typeof raw.notes === 'string' ? cleanText(raw.notes, MAX_NOTE_LENGTH) : '',
    consentNote: typeof raw.consentNote === 'string' ? cleanText(raw.consentNote, MAX_NOTE_LENGTH) : '',
    possibleDuplicates: list(raw.possibleDuplicates, 10, (item) => (typeof item === 'string' && /^[\w:.-]{1,120}$/.test(item) ? item : null)),
  }
}

export function validateSuppression(raw: unknown, now: number = Date.now()): Suppression | null {
  if (!isObject(raw)) return null
  const id = text(raw.id, 120)
  const value = text(raw.value, 300)
  const kind = oneOf<SuppressionKind | ''>(raw.kind, [...SUPPRESSION_KINDS, ''], '')
  if (id === null || !/^[\w:.-]+$/.test(id) || value === null || kind === '') return null
  return { id, kind, value, reason: typeof raw.reason === 'string' ? cleanText(raw.reason, 200) : '', addedAt: time(raw.addedAt, now) }
}

export interface Validated<T> {
  items: T[]
  /** Entries that were unreadable and left out. */
  rejected: number
}

export function validateAll<T>(raw: unknown, validate: (item: unknown) => T | null, max: number): Validated<T> {
  if (!Array.isArray(raw)) return { items: [], rejected: 0 }
  const items: T[] = []
  let rejected = 0
  const seen = new Set<string>()
  for (const entry of raw.slice(0, max)) {
    const item = validate(entry)
    const id = (item as { id?: string } | null)?.id
    if (item === null || id === undefined || seen.has(id)) {
      rejected += 1
      continue
    }
    seen.add(id)
    items.push(item)
  }
  rejected += Math.max(0, raw.length - max)
  return { items, rejected }
}
