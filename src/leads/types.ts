import type { FieldKey, SocialLink } from '@/extraction/types'

/**
 * Lead model. A lead is a business (or contact point) that one or more crawled pages described.
 * Records from the extractor are merged into leads by `dedupe.ts`; everything the person decides
 * (review, verification, notes, suppression) lives on the lead.
 */

export const MAX_LEADS = 5000
export const MAX_SOURCES_PER_LEAD = 25
export const MAX_NOTE_LENGTH = 500
export const MAX_EMAILS_PER_LEAD = 10
export const MAX_PHONES_PER_LEAD = 10
export const MAX_SOCIALS_PER_LEAD = 12

export const REVIEW_STATUSES = ['new', 'reviewed', 'approved', 'rejected'] as const
export type ReviewStatus = (typeof REVIEW_STATUSES)[number]

export const REVIEW_LABELS: Record<ReviewStatus, string> = {
  new: 'New',
  reviewed: 'Reviewed',
  approved: 'Approved',
  rejected: 'Rejected',
}

/**
 * What has been checked, honestly:
 * - unverified: nothing was checked.
 * - format-checked: a contact value passed a syntax check. No email was sent and no number was called,
 *   so this says nothing about whether the address or number works.
 * - manually-verified: the person confirmed the lead themselves.
 */
export const VERIFICATION_STATUSES = ['unverified', 'format-checked', 'manually-verified'] as const
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number]

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  unverified: 'Unverified',
  'format-checked': 'Format-checked only',
  'manually-verified': 'Verified by you',
}

export type RelevanceLabel = 'unscored' | 'relevant' | 'possible' | 'irrelevant' | 'excluded'

export const RELEVANCE_LABELS: Record<RelevanceLabel, string> = {
  unscored: 'Not scored',
  relevant: 'Relevant',
  possible: 'Possibly relevant',
  irrelevant: 'Not relevant',
  excluded: 'Excluded',
}

export interface Relevance {
  /** 0 to 100, or null when no keywords are set. */
  score: number | null
  label: RelevanceLabel
  /** Keywords that matched, for display and export. */
  matched: string[]
  /** Negative keywords that matched. */
  excludedBy: string[]
}

/** Attribution: the page a value came from and when it was read. */
export interface LeadSource {
  url: string
  foundAt: number
}

export interface Lead {
  id: string
  name: string | null
  website: string | null
  /** True when the website is only the address of the page it was found on, not something the page declared. */
  websiteInferred: boolean
  emails: string[]
  /** Normalised phone numbers: "+" and digits when the country is known, digits only otherwise. */
  phones: string[]
  socials: SocialLink[]
  country: string | null
  city: string | null
  industry: string | null
  description: string | null
  language: string | null
  /** Values from custom-column rules, by column name. */
  custom: Record<string, string[]>
  sources: LeadSource[]
  firstSeenAt: number
  lastSeenAt: number
  /** Standard fields that are still empty. */
  missing: FieldKey[]
  /** 0 to 100, how complete the contact data is. */
  quality: number
  relevance: Relevance
  verification: VerificationStatus
  review: ReviewStatus
  /** Free-text note by the person. */
  notes: string
  /**
   * Evidence of consent that the person has recorded. Public contact details are never treated as consent,
   * so this is empty until the person writes something.
   */
  consentNote: string
  /** Ids of leads that look like the same business but were not merged automatically. */
  possibleDuplicates: string[]
}

export type SuppressionKind = 'email' | 'phone' | 'domain' | 'social'

/** A do-not-contact, do-not-collect entry. Matching leads are skipped when crawls produce them again. */
export interface Suppression {
  id: string
  kind: SuppressionKind
  value: string
  reason: string
  addedAt: number
}
