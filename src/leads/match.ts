/** Normalisation used to decide whether two leads are the same business. */

const LEGAL_WORDS = new Set([
  'ltd', 'limited', 'llc', 'inc', 'incorporated', 'corp', 'corporation', 'co', 'company', 'pvt', 'private',
  'plc', 'gmbh', 'sa', 'srl', 'the', 'and', 'of',
])

/** Lower-case, accent-free word tokens. Works for any script that Unicode marks as letters or numbers. */
export function tokenize(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token !== '')
}

export function nameTokens(name: string): string[] {
  return tokenize(name).filter((token) => !LEGAL_WORDS.has(token))
}

/** Share of the shorter name's words that also appear in the other. 1 means one name contains the other. */
export function nameOverlap(a: string, b: string): number {
  const first = new Set(nameTokens(a))
  const second = new Set(nameTokens(b))
  if (first.size === 0 || second.size === 0) return 1
  let shared = 0
  for (const token of first) if (second.has(token)) shared += 1
  return shared / Math.min(first.size, second.size)
}

export const NAME_OVERLAP_THRESHOLD = 0.6

/** A missing name never blocks a merge; two different names do. */
export function namesCompatible(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return true
  return nameOverlap(a, b) >= NAME_OVERLAP_THRESHOLD
}

/** Digits of a country calling code ("+92", "0092", " 92 " all give "92"), or '' when it is not 1 to 3 digits. */
export function normalizeCallingCode(input: string): string {
  const digits = input.replace(/\D/g, '').replace(/^0+/, '')
  return /^[1-9]\d{0,2}$/.test(digits) ? digits : ''
}

/**
 * Brings the different ways of writing one number to a single form.
 * "+92 42 3555 0100", "0092 42 3555 0100" and "042 3555 0100" all give "+924235550100" when the
 * default calling code is 92. Without a default code, a number without "+" stays as written (digits only),
 * so it can still match itself but never an international form.
 */
export function canonicalPhone(phone: string, callingCode: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits === '') return phone
  if (phone.startsWith('+')) return `+${digits}`
  // "00" is the international call prefix in most countries and means the same as "+".
  if (digits.startsWith('00')) return `+${digits.slice(2)}`
  if (callingCode === '') return digits
  if (digits.startsWith('0')) return `+${callingCode}${digits.replace(/^0+/, '')}`
  if (digits.startsWith(callingCode) && digits.length >= callingCode.length + 8) return `+${digits}`
  return `+${callingCode}${digits}`
}

export function phoneKey(phone: string): string {
  return phone.startsWith('+') ? phone : `local:${phone}`
}

/** Host without "www.", lower-case, or null for anything that is not an http(s) URL. */
export function hostOf(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
}
