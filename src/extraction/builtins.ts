import { cleanText, MAX_DESCRIPTION_LENGTH, normalizeEmail, normalizePhone, normalizeWebUrl } from '@/extraction/normalize'
import type { SocialLink, SocialPlatform } from '@/extraction/types'

/** Upper bounds so a huge or hostile page cannot make extraction slow or memory hungry. */
const MAX_TEXT_CHARS = 300_000
const MAX_JSON_LD_CHARS = 200_000
const MAX_JSON_LD_NODES = 500
const MAX_JSON_LD_DEPTH = 6
const MAX_TEXT_EMAILS = 25
const MAX_TEXT_PHONES = 15
const MAX_ANCHORS = 3000

const SKIPPED_TEXT_PARENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'HEAD'])

/** The text a visitor would read: no script, style or template content. Capped in length. */
export function visibleText(doc: Document): string {
  const root = doc.body
  if (!root) return ''
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */)
  const parts: string[] = []
  let total = 0
  for (let node = walker.nextNode(); node !== null && total < MAX_TEXT_CHARS; node = walker.nextNode()) {
    if (SKIPPED_TEXT_PARENTS.has(node.parentElement?.tagName ?? '')) continue
    const text = node.nodeValue ?? ''
    parts.push(text)
    total += text.length + 1
  }
  // Newlines between text nodes: numbers in neighbouring elements (a phone, then a street number)
  // must not be read as one number.
  return parts.join('\n').slice(0, MAX_TEXT_CHARS)
}

// ---- emails and phones in text -------------------------------------------------------------

const isEmailLocalChar = (code: number) =>
  (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 46 || code === 95 || code === 43 || code === 45 || code === 39
const isEmailDomainChar = (code: number) =>
  (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 46 || code === 45

/**
 * Finds addresses by walking outward from each "@". A linear scan instead of one large regular
 * expression, so unusual text cannot cause slow matching.
 */
export function findEmailsInText(text: string): string[] {
  const found: string[] = []
  let at = text.indexOf('@')
  while (at !== -1 && found.length < MAX_TEXT_EMAILS) {
    let start = at
    while (start > 0 && at - start < 64 && isEmailLocalChar(text.charCodeAt(start - 1))) start -= 1
    let end = at + 1
    while (end < text.length && end - at < 254 && isEmailDomainChar(text.charCodeAt(end))) end += 1
    const candidate = text
      .slice(start, end)
      .replace(/^[.\-'+_]+/, '')
      .replace(/[.\-]+$/, '')
    const email = normalizeEmail(candidate)
    if (email !== null && !found.includes(email)) found.push(email)
    at = text.indexOf('@', Math.max(end, at + 1))
  }
  return found
}

// Spaces and tabs only (not newlines), so a number ends where its element ends.
const PHONE_CANDIDATE = /(?:\+|\b00)?\(?\d[\d \t().-]{5,20}\d/g

export function findPhonesInText(text: string): string[] {
  const found: string[] = []
  for (const match of text.matchAll(PHONE_CANDIDATE)) {
    const phone = normalizePhone(match[0])
    if (phone !== null && !found.includes(phone)) found.push(phone)
    if (found.length >= MAX_TEXT_PHONES) break
  }
  return found
}

// ---- social links --------------------------------------------------------------------------

const SOCIAL_HOSTS: Array<[RegExp, SocialPlatform]> = [
  [/^(?:[a-z]{2}\.|m\.|mobile\.|web\.)?(?:facebook\.com|fb\.com)$/, 'facebook'],
  [/^instagram\.com$/, 'instagram'],
  [/^(?:[a-z]{2,3}\.)?linkedin\.com$/, 'linkedin'],
  [/^(?:x\.com|twitter\.com|mobile\.twitter\.com)$/, 'x'],
  [/^(?:m\.)?youtube\.com$/, 'youtube'],
  [/^tiktok\.com$/, 'tiktok'],
  [/^(?:[a-z]{2}\.)?pinterest\.[a-z.]{2,6}$/, 'pinterest'],
  [/^(?:old\.|new\.)?reddit\.com$/, 'reddit'],
]

const FACEBOOK_NON_PROFILE = new Set(['sharer', 'sharer.php', 'share', 'share.php', 'dialog', 'plugins', 'tr', 'login', 'login.php', 'l.php', 'policies', 'help', 'privacy', 'legal', 'watch', 'events', 'marketplace', 'hashtag', 'photo', 'photo.php', 'permalink.php', 'story.php'])
const INSTAGRAM_NON_PROFILE = new Set(['p', 'reel', 'reels', 'explore', 'accounts', 'share', 'direct', 'stories', 'about', 'legal', 'developer'])
const X_NON_PROFILE = new Set(['share', 'intent', 'home', 'i', 'search', 'hashtag', 'login', 'explore', 'settings', 'compose', 'tos', 'privacy', 'messages', 'notifications'])
const PINTEREST_NON_PROFILE = new Set(['pin', 'ideas', 'search', 'login', 'business', 'today', 'topics', 'about'])

/**
 * Turns a link into a canonical public-profile URL for a known platform, or null. Share buttons,
 * login pages, post permalinks and other non-profile links are rejected.
 */
export function classifySocialUrl(input: string, base?: string): SocialLink | null {
  const normalized = normalizeWebUrl(input, base)
  if (normalized === null) return null
  const url = new URL(normalized)
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  const platform = SOCIAL_HOSTS.find(([pattern]) => pattern.test(host))?.[1]
  if (!platform) return null

  const segments = url.pathname.split('/').filter(Boolean)
  const first = (segments[0] ?? '').toLowerCase()
  if (first === '') return null

  let path: string | null = null
  switch (platform) {
    case 'facebook':
      if (first === 'profile.php') {
        const id = url.searchParams.get('id')
        path = id !== null && /^\d{5,20}$/.test(id) ? `/profile.php?id=${id}` : null
      } else if (!FACEBOOK_NON_PROFILE.has(first) && first !== 'groups') {
        path = `/${segments[0]}`
      } else if (first === 'groups' && segments[1]) {
        path = `/groups/${segments[1]}`
      }
      break
    case 'instagram':
      path = INSTAGRAM_NON_PROFILE.has(first) ? null : `/${segments[0]}`
      break
    case 'linkedin':
      path = ['company', 'in', 'school', 'showcase'].includes(first) && segments[1] ? `/${first}/${segments[1]}` : null
      break
    case 'x':
      path = X_NON_PROFILE.has(first) ? null : `/${segments[0]}`
      break
    case 'youtube':
      if (first.startsWith('@')) path = `/${segments[0]}`
      else if (['channel', 'c', 'user'].includes(first) && segments[1]) path = `/${first}/${segments[1]}`
      break
    case 'tiktok':
      path = first.startsWith('@') ? `/${segments[0]}` : null
      break
    case 'pinterest':
      path = PINTEREST_NON_PROFILE.has(first) ? null : `/${segments[0]}`
      break
    case 'reddit':
      path = ['r', 'user', 'u'].includes(first) && segments[1] ? `/${first}/${segments[1]}` : null
      break
  }
  if (path === null) return null
  return { platform, url: `https://${platformHost(platform, host)}${path}` }
}

function platformHost(platform: SocialPlatform, host: string): string {
  switch (platform) {
    case 'facebook': return 'www.facebook.com'
    case 'instagram': return 'www.instagram.com'
    case 'linkedin': return 'www.linkedin.com'
    case 'x': return 'x.com'
    case 'youtube': return 'www.youtube.com'
    case 'tiktok': return 'www.tiktok.com'
    case 'pinterest': return `www.${host}`
    case 'reddit': return 'www.reddit.com'
  }
}

/** Anchors in document order: mailto:, tel: and social profile links. */
export function readLinks(doc: Document, pageUrl: string): { emails: string[]; phones: string[]; socials: SocialLink[] } {
  const emails: string[] = []
  const phones: string[] = []
  const socials: SocialLink[] = []
  const anchors = Array.from(doc.querySelectorAll('a[href]')).slice(0, MAX_ANCHORS)
  for (const anchor of anchors) {
    const href = (anchor.getAttribute('href') ?? '').trim()
    const lower = href.slice(0, 7).toLowerCase()
    if (lower.startsWith('mailto:')) {
      // mailto: may list several addresses separated by commas.
      for (const part of href.slice(7).split('?')[0]?.split(',') ?? []) {
        let decoded = part
        try {
          decoded = decodeURIComponent(part)
        } catch {
          // keep the raw text
        }
        const email = normalizeEmail(decoded)
        if (email !== null && !emails.includes(email)) emails.push(email)
      }
    } else if (lower.startsWith('tel:')) {
      const phone = normalizePhone(decodeSafe(href.slice(4)))
      if (phone !== null && !phones.includes(phone)) phones.push(phone)
    } else {
      const social = classifySocialUrl(href, pageUrl)
      if (social !== null && !socials.some((existing) => existing.url === social.url)) socials.push(social)
    }
  }
  return { emails, phones, socials }
}

function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

// ---- JSON-LD -------------------------------------------------------------------------------

export interface JsonLdBusiness {
  name: string | null
  url: string | null
  email: string | null
  phone: string | null
  description: string | null
  city: string | null
  country: string | null
  industry: string | null
  sameAs: string[]
}

const BUSINESS_TYPE = /(Organization|Corporation|Business|Store|Restaurant|Hotel|Agent|Service|Clinic|Dentist|Physician|School|Company)$/
const GENERIC_TYPES = new Set(['Organization', 'LocalBusiness', 'Corporation', 'Store'])

function asString(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  if (value && typeof value === 'object' && !Array.isArray(value)) return asString((value as Record<string, unknown>).name)
  return null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]
}

function humanizeType(type: string): string {
  const spaced = type.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/**
 * Business data from schema.org JSON-LD. The script text is parsed as JSON data and never run.
 * Only organisations and businesses are read: "Person" entries are ignored on purpose so the tool
 * does not build profiles of private individuals.
 */
export function readJsonLd(doc: Document): JsonLdBusiness[] {
  const businesses: JsonLdBusiness[] = []
  let visited = 0

  const visit = (node: unknown, depth: number): void => {
    if (visited >= MAX_JSON_LD_NODES || depth > MAX_JSON_LD_DEPTH || node === null || typeof node !== 'object') return
    visited += 1
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1)
      return
    }
    const record = node as Record<string, unknown>
    const types = asArray(record['@type']).filter((type): type is string => typeof type === 'string')
    const businessType = types.find((type) => BUSINESS_TYPE.test(type))
    if (businessType !== undefined) businesses.push(toBusiness(record, types))
    if (record['@graph'] !== undefined) visit(record['@graph'], depth + 1)
  }

  for (const script of Array.from(doc.querySelectorAll('script[type]'))) {
    if ((script.getAttribute('type') ?? '').trim().toLowerCase() !== 'application/ld+json') continue
    const text = script.textContent ?? ''
    if (text.length === 0 || text.length > MAX_JSON_LD_CHARS) continue
    try {
      visit(JSON.parse(text), 0)
    } catch {
      // Invalid JSON is ignored; the page simply has no usable structured data.
    }
  }
  return businesses
}

function toBusiness(record: Record<string, unknown>, types: string[]): JsonLdBusiness {
  const address = asArray(record.address)[0]
  const addressRecord = address && typeof address === 'object' ? (address as Record<string, unknown>) : null
  const specific = types.find((type) => !GENERIC_TYPES.has(type) && BUSINESS_TYPE.test(type))
  const text = (value: unknown, max?: number) => {
    const raw = asString(value)
    return raw === null ? null : cleanText(raw, max) || null
  }
  return {
    name: text(record.name, 200),
    url: asString(record.url),
    email: asString(record.email),
    phone: asString(record.telephone),
    description: text(record.description, MAX_DESCRIPTION_LENGTH),
    city: addressRecord ? text(addressRecord.addressLocality, 200) : null,
    country: addressRecord ? text(addressRecord.addressCountry, 200) : null,
    industry: specific ? humanizeType(specific) : null,
    sameAs: asArray(record.sameAs).filter((item): item is string => typeof item === 'string').slice(0, 20),
  }
}

// ---- meta tags -----------------------------------------------------------------------------

export interface PageMeta {
  title: string | null
  siteName: string | null
  description: string | null
  language: string | null
}

function metaContent(doc: Document, key: 'name' | 'property', value: string): string | null {
  for (const meta of Array.from(doc.querySelectorAll(`meta[${key}]`))) {
    if ((meta.getAttribute(key) ?? '').trim().toLowerCase() === value) {
      const content = cleanText(meta.getAttribute('content') ?? '', MAX_DESCRIPTION_LENGTH)
      if (content !== '') return content
    }
  }
  return null
}

export function readMeta(doc: Document): PageMeta {
  const title = cleanText(doc.title, 300)
  const lang = cleanText(doc.documentElement.getAttribute('lang') ?? '', 20)
  return {
    title: title === '' ? null : title,
    siteName: metaContent(doc, 'property', 'og:site_name'),
    description: metaContent(doc, 'name', 'description') ?? metaContent(doc, 'property', 'og:description'),
    language: /^[a-z]{2,3}(?:[-_][a-z0-9]{2,8})*$/i.test(lang) ? lang : null,
  }
}

/** "Acme Realty | Home" becomes "Acme Realty". Used only as a last-resort name. */
export function nameFromTitle(title: string): string {
  const first = title.split(/\s+[|–—-]\s+|\s*[|]\s*/)[0] ?? title
  return cleanText(first, 200)
}
