/**
 * Extraction model. Rules describe WHERE to read a value (CSS selector plus text or an attribute);
 * built-in extractors read standard places (mailto and tel links, JSON-LD, meta tags, social links).
 * Everything here works on an inert DOMParser document and produces plain strings only.
 */

/** Lead fields a rule can fill. */
export const FIELD_KEYS = ['name', 'website', 'email', 'phone', 'social', 'country', 'city', 'industry', 'description'] as const
export type FieldKey = (typeof FIELD_KEYS)[number]

/** A rule fills one standard field, or a free-form custom column. */
export type RuleTarget = FieldKey | 'custom'

export const FIELD_LABELS: Record<FieldKey, string> = {
  name: 'Business name',
  website: 'Website',
  email: 'Email',
  phone: 'Phone',
  social: 'Social profile',
  country: 'Country',
  city: 'City',
  industry: 'Industry',
  description: 'Description',
}

export type ValueSource = 'text' | 'attribute'

/** Clean-up applied to every value a rule reads. Fields with a type (email, phone, website, social) are always validated. */
export type Transform = 'none' | 'lowercase' | 'collapse-space'

export interface ExtractionRule {
  id: string
  /** Short label shown in the editor and in diagnostics. */
  label: string
  enabled: boolean
  target: RuleTarget
  /** Column name when target is "custom". */
  customName: string
  selector: string
  source: ValueSource
  /** Attribute to read when source is "attribute", for example href or content. */
  attribute: string
  /** Read every match (up to a cap) instead of only the first. */
  multiple: boolean
  transform: Transform
}

export interface BuiltinToggles {
  /** mailto: links and email addresses written in the visible text. */
  emails: boolean
  /** tel: links and phone numbers written in the visible text. */
  phones: boolean
  /** Links to Facebook, Instagram, LinkedIn, X, YouTube, TikTok, Pinterest and Reddit profiles. */
  social: boolean
  /** schema.org data in <script type="application/ld+json">, read as data and never executed. */
  jsonLd: boolean
  /** Page title, og:site_name, meta description and the html lang attribute. */
  meta: boolean
}

export interface RuleSet {
  version: 1
  name: string
  builtins: BuiltinToggles
  rules: ExtractionRule[]
}

export type SocialPlatform = 'facebook' | 'instagram' | 'linkedin' | 'x' | 'youtube' | 'tiktok' | 'pinterest' | 'reddit'

export interface SocialLink {
  platform: SocialPlatform
  url: string
}

/** Where a value came from, kept for attribution and for deciding how far to trust it. */
export type Provenance = 'rule' | 'mailto' | 'tel' | 'text' | 'json-ld' | 'meta' | 'link' | 'page-url'

export interface Sourced<T> {
  value: T
  from: Provenance
  /** Rule label when from is "rule". */
  rule?: string
}

export interface RuleDiagnostic {
  ruleId: string
  label: string
  /** How many elements the selector matched. */
  matched: number
  /** How many values survived validation. */
  values: number
  /** The first value that was accepted, so the editor can show what the rule reads. */
  sample?: string
  error?: string
}

export interface ExtractedFields {
  name: Sourced<string> | null
  website: Sourced<string> | null
  emails: Array<Sourced<string>>
  phones: Array<Sourced<string>>
  socials: Array<Sourced<SocialLink>>
  country: Sourced<string> | null
  city: Sourced<string> | null
  industry: Sourced<string> | null
  description: Sourced<string> | null
  language: string | null
}

/** One page's extraction result. Stage 5 turns candidates into managed, de-duplicated leads. */
export interface ExtractedRecord {
  id: string
  sourceUrl: string
  extractedAt: number
  fields: ExtractedFields
  /** Values from custom-column rules, by column name. */
  custom: Record<string, string[]>
  diagnostics: RuleDiagnostic[]
  /** Standard fields that stayed empty. */
  missing: FieldKey[]
}

export interface ExtractionOutput {
  /** Null when the page held nothing that looks like a lead. */
  record: ExtractedRecord | null
  diagnostics: RuleDiagnostic[]
}
