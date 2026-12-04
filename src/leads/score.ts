import { isPlaceholderEmail } from '@/extraction/normalize'
import type { FieldKey } from '@/extraction/types'
import type { Lead, VerificationStatus } from '@/leads/types'

/** Which standard fields a lead still lacks. Placeholder emails (example.com and similar) do not count as an email. */
export function missingFields(lead: Pick<Lead, 'name' | 'website' | 'emails' | 'phones' | 'socials' | 'country' | 'city' | 'industry' | 'description'>): FieldKey[] {
  const missing: FieldKey[] = []
  if (!lead.name) missing.push('name')
  if (!lead.website) missing.push('website')
  if (!lead.emails.some((email) => !isPlaceholderEmail(email))) missing.push('email')
  if (lead.phones.length === 0) missing.push('phone')
  if (lead.socials.length === 0) missing.push('social')
  if (!lead.country) missing.push('country')
  if (!lead.city) missing.push('city')
  if (!lead.industry) missing.push('industry')
  if (!lead.description) missing.push('description')
  return missing
}

const WEIGHTS: Record<FieldKey, number> = {
  name: 20,
  email: 20,
  phone: 15,
  website: 15,
  social: 10,
  country: 5,
  city: 5,
  industry: 5,
  description: 5,
}

/** Completeness from 0 to 100: how much of the useful contact data is present. Says nothing about whether it is correct. */
export function qualityScore(missing: readonly FieldKey[]): number {
  const lost = missing.reduce((sum, key) => sum + WEIGHTS[key], 0)
  return 100 - lost
}

/** Automatic status: "format-checked" when a contact value passes a syntax check, never above that. */
export function autoVerification(lead: Pick<Lead, 'emails' | 'phones'>): VerificationStatus {
  const hasRealEmail = lead.emails.some((email) => !isPlaceholderEmail(email))
  return hasRealEmail || lead.phones.length > 0 ? 'format-checked' : 'unverified'
}
