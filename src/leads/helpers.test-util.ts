import type { ExtractedRecord, Provenance, SocialLink } from '@/extraction/types'
import { EMPTY_KEYWORDS } from '@/leads/keywords'
import type { IngestOptions } from '@/leads/dedupe'

interface RecordInput {
  url?: string
  at?: number
  name?: string | null
  website?: string | null
  websiteFrom?: Provenance
  emails?: string[]
  phones?: string[]
  socials?: SocialLink[]
  country?: string
  city?: string
  industry?: string
  description?: string
  custom?: Record<string, string[]>
}

let counter = 0

/** Builds an extractor record without going through HTML. */
export function makeRecord(input: RecordInput = {}): ExtractedRecord {
  counter += 1
  const sourceUrl = input.url ?? `http://localhost:4400/page-${counter}.html`
  const sourced = <T,>(value: T, from: Provenance = 'text') => ({ value, from })
  return {
    id: `rec-${sourceUrl.replace(/\W+/g, '-')}`,
    sourceUrl,
    extractedAt: input.at ?? 1_000 + counter,
    fields: {
      name: input.name === null || input.name === undefined ? null : sourced(input.name, 'json-ld'),
      website: input.website ? sourced(input.website, input.websiteFrom ?? 'json-ld') : null,
      emails: (input.emails ?? []).map((email) => sourced(email, 'mailto')),
      phones: (input.phones ?? []).map((phone) => sourced(phone, 'tel')),
      socials: (input.socials ?? []).map((social) => sourced(social, 'link')),
      country: input.country ? sourced(input.country) : null,
      city: input.city ? sourced(input.city) : null,
      industry: input.industry ? sourced(input.industry) : null,
      description: input.description ? sourced(input.description) : null,
      language: null,
    },
    custom: input.custom ?? {},
    diagnostics: [],
    missing: [],
  }
}

export const defaultOptions = (overrides: Partial<IngestOptions> = {}): IngestOptions => ({
  keywords: EMPTY_KEYWORDS,
  callingCode: '',
  suppressions: [],
  ...overrides,
})
