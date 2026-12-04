import { normalizeEmail } from '@/extraction/normalize'
import { canonicalPhone, hostOf, phoneKey } from '@/leads/match'
import type { Lead, Suppression, SuppressionKind } from '@/leads/types'

/**
 * Do-not-contact / do-not-collect list. A suppressed email, number, domain or profile is skipped when a
 * crawl finds it again, so deleting a lead and then re-crawling does not bring it back.
 */

export const MAX_SUPPRESSIONS = 5000
const DOMAIN = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/

/** Cleans a value typed or imported for a suppression kind. Returns null when it is not valid. */
export function normalizeSuppressionValue(kind: SuppressionKind, input: string, callingCode = ''): string | null {
  const text = input.trim()
  if (text === '' || text.length > 300) return null
  switch (kind) {
    case 'email':
      return normalizeEmail(text)
    case 'phone': {
      const digits = text.replace(/\D/g, '')
      if (!/^[+\d][\d\s().-]*$/.test(text) || digits.length < 7 || digits.length > 15) return null
      return phoneKey(canonicalPhone(text.replace(/^00/, '+'), callingCode))
    }
    case 'domain': {
      const host = text.includes('/') || text.includes(':') ? hostOf(text) : text.toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
      return host !== null && DOMAIN.test(host) ? host : null
    }
    case 'social': {
      try {
        const url = new URL(text)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
        url.hash = ''
        url.search = ''
        return url.href.replace(/\/$/, '').toLowerCase()
      } catch {
        return null
      }
    }
  }
}

const domainMatches = (host: string, domain: string): boolean => host === domain || host.endsWith(`.${domain}`)

/** The first suppression that covers this lead, or null. */
export function findSuppression(lead: Pick<Lead, 'emails' | 'phones' | 'website' | 'websiteInferred' | 'socials'>, list: readonly Suppression[]): Suppression | null {
  if (list.length === 0) return null
  const emails = new Set(lead.emails)
  const phones = new Set(lead.phones.map(phoneKey))
  const socials = new Set(lead.socials.map((social) => social.url.replace(/\/$/, '').toLowerCase()))
  const emailHosts = lead.emails.map((email) => email.slice(email.indexOf('@') + 1))
  // An inferred website is only the page the lead was found on (it could be a directory), so it never suppresses.
  const siteHost = lead.website !== null && !lead.websiteInferred ? hostOf(lead.website) : null
  for (const entry of list) {
    if (entry.kind === 'email' && emails.has(entry.value)) return entry
    if (entry.kind === 'phone' && phones.has(entry.value)) return entry
    if (entry.kind === 'social' && socials.has(entry.value)) return entry
    if (entry.kind === 'domain') {
      if (emailHosts.some((host) => domainMatches(host, entry.value))) return entry
      if (siteHost !== null && domainMatches(siteHost, entry.value)) return entry
    }
  }
  return null
}

/** What to remember when a lead is suppressed: every way it could be found again. */
export function suppressionsFor(
  lead: Pick<Lead, 'emails' | 'phones' | 'website' | 'websiteInferred' | 'socials'>,
  reason: string,
  now: number,
): Array<Omit<Suppression, 'id'>> {
  const out: Array<Omit<Suppression, 'id'>> = []
  for (const email of lead.emails) out.push({ kind: 'email', value: email, reason, addedAt: now })
  for (const phone of lead.phones) out.push({ kind: 'phone', value: phoneKey(phone), reason, addedAt: now })
  for (const social of lead.socials) out.push({ kind: 'social', value: social.url.replace(/\/$/, '').toLowerCase(), reason, addedAt: now })
  const host = lead.website !== null && !lead.websiteInferred ? hostOf(lead.website) : null
  if (host !== null) out.push({ kind: 'domain', value: host, reason, addedAt: now })
  return out
}
