import {
  classifySocialUrl,
  findEmailsInText,
  findPhonesInText,
  nameFromTitle,
  readJsonLd,
  readLinks,
  readMeta,
  visibleText,
} from '@/extraction/builtins'
import {
  cleanText,
  isPlaceholderEmail,
  MAX_DESCRIPTION_LENGTH,
  MAX_VALUES_PER_RULE,
  normalizeEmail,
  normalizePhone,
  normalizeWebUrl,
  websiteOrigin,
} from '@/extraction/normalize'
import { validateSelector } from '@/extraction/selector'
import {
  FIELD_KEYS,
  type ExtractedFields,
  type ExtractedRecord,
  type ExtractionOutput,
  type ExtractionRule,
  type FieldKey,
  type Provenance,
  type RuleDiagnostic,
  type RuleSet,
  type SocialLink,
  type Sourced,
} from '@/extraction/types'

const MAX_EMAILS = 10
const MAX_PHONES = 10
const MAX_SOCIALS = 12
/** Elements a selector may match before the rest are ignored. */
const MAX_MATCHED_ELEMENTS = 200

interface RuleValues {
  rule: ExtractionRule
  values: string[]
}

function readElementValue(element: Element, rule: ExtractionRule): string | null {
  if (rule.source === 'attribute') return element.getAttribute(rule.attribute)
  const tag = element.tagName
  if (tag === 'SCRIPT' || tag === 'STYLE') return null
  return element.textContent
}

function applyTransform(value: string, rule: ExtractionRule): string {
  const cleaned = cleanText(value, MAX_DESCRIPTION_LENGTH)
  return rule.transform === 'lowercase' ? cleaned.toLowerCase() : cleaned
}

/** Validates a rule's raw value for the field it targets. Returns null when it should be dropped. */
function validateForTarget(rule: ExtractionRule, value: string, pageUrl: string): string | null {
  switch (rule.target) {
    case 'email':
      return normalizeEmail(value)
    case 'phone':
      return normalizePhone(value)
    case 'website':
      return normalizeWebUrl(value, pageUrl)
    case 'social': {
      const social = classifySocialUrl(value, pageUrl)
      return social === null ? null : social.url
    }
    case 'description':
      return value === '' ? null : value.slice(0, MAX_DESCRIPTION_LENGTH)
    default:
      return value === '' ? null : value.slice(0, 200)
  }
}

function runRule(doc: Document, rule: ExtractionRule, pageUrl: string): { values: string[]; diagnostic: RuleDiagnostic } {
  const diagnostic: RuleDiagnostic = { ruleId: rule.id, label: rule.label, matched: 0, values: 0 }
  const check = validateSelector(rule.selector)
  if (!check.ok) {
    diagnostic.error = check.error
    return { values: [], diagnostic }
  }
  if (rule.source === 'attribute' && rule.attribute.trim() === '') {
    diagnostic.error = 'Choose which attribute to read, for example href or content.'
    return { values: [], diagnostic }
  }

  let elements: Element[]
  try {
    elements = rule.multiple ? Array.from(doc.querySelectorAll(rule.selector)).slice(0, MAX_MATCHED_ELEMENTS) : [doc.querySelector(rule.selector)].filter((el): el is Element => el !== null)
  } catch {
    diagnostic.error = 'The browser could not run this selector.'
    return { values: [], diagnostic }
  }
  diagnostic.matched = elements.length

  const values: string[] = []
  for (const element of elements) {
    const raw = readElementValue(element, rule)
    if (raw === null) continue
    const valid = validateForTarget(rule, applyTransform(raw, rule), pageUrl)
    if (valid !== null && !values.includes(valid)) values.push(valid)
    if (values.length >= MAX_VALUES_PER_RULE) break
  }
  diagnostic.values = values.length
  if (values[0] !== undefined) diagnostic.sample = values[0].slice(0, 120)
  return { values, diagnostic }
}

function stableId(url: string): string {
  // FNV-1a, so the same page always gets the same record id (useful for replacing it on a re-crawl).
  let hash = 0x811c9dc5
  for (let index = 0; index < url.length; index += 1) {
    hash ^= url.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return `rec-${hash.toString(16).padStart(8, '0')}`
}

function pushUnique<T>(list: Array<Sourced<T>>, item: Sourced<T>, key: (value: T) => string, max: number): void {
  if (list.length >= max) return
  if (list.some((existing) => key(existing.value) === key(item.value))) return
  list.push(item)
}

function firstRuleValue(results: RuleValues[], target: ExtractionRule['target']): Sourced<string> | null {
  for (const { rule, values } of results) {
    if (rule.target === target && values[0] !== undefined) return { value: values[0], from: 'rule', rule: rule.label }
  }
  return null
}

/**
 * Reads one page. `doc` must be an inert document (DOMParser output); nothing in it is executed
 * or attached to the app's DOM. Returns a record only when the page holds something that looks
 * like a lead: contact details, a social profile, structured business data, or a value from one
 * of your own rules.
 */
export function extractFromDocument(doc: Document, pageUrl: string, ruleSet: RuleSet, now: number): ExtractionOutput {
  const { builtins } = ruleSet
  const diagnostics: RuleDiagnostic[] = []
  const results: RuleValues[] = []
  for (const rule of ruleSet.rules) {
    if (!rule.enabled) continue
    const { values, diagnostic } = runRule(doc, rule, pageUrl)
    diagnostics.push(diagnostic)
    results.push({ rule, values })
  }

  const links = builtins.emails || builtins.phones || builtins.social ? readLinks(doc, pageUrl) : { emails: [], phones: [], socials: [] }
  const businesses = builtins.jsonLd ? readJsonLd(doc) : []
  const business = businesses[0] ?? null
  const meta = builtins.meta ? readMeta(doc) : { title: null, siteName: null, description: null, language: null }
  const text = builtins.emails || builtins.phones ? visibleText(doc) : ''

  // Emails: your rules first, then structured data, mailto links, then text on the page.
  const emails: Array<Sourced<string>> = []
  const phones: Array<Sourced<string>> = []
  const socials: Array<Sourced<SocialLink>> = []
  const custom: Record<string, string[]> = {}

  for (const { rule, values } of results) {
    const from: Provenance = 'rule'
    for (const value of values) {
      if (rule.target === 'email') pushUnique(emails, { value, from, rule: rule.label }, (v) => v, MAX_EMAILS)
      else if (rule.target === 'phone') pushUnique(phones, { value, from, rule: rule.label }, (v) => v, MAX_PHONES)
      else if (rule.target === 'social') {
        const social = classifySocialUrl(value)
        if (social) pushUnique(socials, { value: social, from, rule: rule.label }, (v) => v.url, MAX_SOCIALS)
      } else if (rule.target === 'custom') {
        const column = cleanText(rule.customName, 60) || rule.label
        custom[column] = [...(custom[column] ?? []), value].slice(0, MAX_VALUES_PER_RULE)
      }
    }
  }

  const addEmail = (raw: string | null, from: Provenance) => {
    const email = raw === null ? null : normalizeEmail(raw)
    if (email !== null && !isPlaceholderEmail(email)) pushUnique(emails, { value: email, from }, (v) => v, MAX_EMAILS)
  }
  const addPhone = (raw: string | null, from: Provenance) => {
    const phone = raw === null ? null : normalizePhone(raw)
    if (phone !== null) pushUnique(phones, { value: phone, from }, (v) => v, MAX_PHONES)
  }

  // Structured data is its own switch and only exists when it is on.
  if (business) {
    addEmail(business.email, 'json-ld')
    addPhone(business.phone, 'json-ld')
  }
  if (builtins.emails) {
    for (const email of links.emails) addEmail(email, 'mailto')
    for (const email of findEmailsInText(text)) addEmail(email, 'text')
  }
  if (builtins.phones) {
    for (const phone of links.phones) addPhone(phone, 'tel')
    for (const phone of findPhonesInText(text)) addPhone(phone, 'text')
  }
  if (builtins.social) {
    for (const social of links.socials) pushUnique(socials, { value: social, from: 'link' }, (v) => v.url, MAX_SOCIALS)
    for (const same of business?.sameAs ?? []) {
      const social = classifySocialUrl(same)
      if (social) pushUnique(socials, { value: social, from: 'json-ld' }, (v) => v.url, MAX_SOCIALS)
    }
  }

  const nameFromRule = firstRuleValue(results, 'name')
  const name: Sourced<string> | null =
    nameFromRule ??
    (business?.name ? { value: business.name, from: 'json-ld' } : null) ??
    (meta.siteName ? { value: meta.siteName, from: 'meta' } : null) ??
    (meta.title && nameFromTitle(meta.title) !== '' ? { value: nameFromTitle(meta.title), from: 'meta' } : null)

  const websiteRule = firstRuleValue(results, 'website')
  const jsonLdSite = business?.url ? normalizeWebUrl(business.url, pageUrl) : null
  const pageOrigin = websiteOrigin(pageUrl)
  const website: Sourced<string> | null =
    websiteRule ?? (jsonLdSite ? { value: jsonLdSite, from: 'json-ld' } : null) ?? (pageOrigin ? { value: pageOrigin, from: 'page-url' } : null)

  const textField = (target: 'country' | 'city' | 'industry' | 'description', fromBusiness: string | null, fromMeta: string | null = null): Sourced<string> | null =>
    firstRuleValue(results, target) ??
    (fromBusiness ? { value: fromBusiness, from: 'json-ld' as const } : null) ??
    (fromMeta ? { value: fromMeta, from: 'meta' as const } : null)

  const fields: ExtractedFields = {
    name,
    website,
    emails,
    phones,
    socials,
    country: textField('country', business?.country ?? null),
    city: textField('city', business?.city ?? null),
    industry: textField('industry', business?.industry ?? null),
    description: textField('description', business?.description ?? null, meta.description),
    language: meta.language,
  }

  const hasSignal =
    emails.length > 0 ||
    phones.length > 0 ||
    socials.length > 0 ||
    business !== null ||
    nameFromRule !== null ||
    Object.keys(custom).length > 0
  if (!hasSignal) return { record: null, diagnostics }

  const missing: FieldKey[] = FIELD_KEYS.filter((key) => {
    switch (key) {
      case 'email': return emails.length === 0
      case 'phone': return phones.length === 0
      case 'social': return socials.length === 0
      default: return fields[key] === null
    }
  })

  const record: ExtractedRecord = {
    id: stableId(pageUrl),
    sourceUrl: pageUrl,
    extractedAt: now,
    fields,
    custom,
    diagnostics,
    missing,
  }
  return { record, diagnostics }
}
