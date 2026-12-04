/**
 * Validation and normalisation of extracted values. Every value that ends up in a record goes
 * through one of these, so a hostile page cannot smuggle script URLs or control characters into
 * the app, an export or a spreadsheet.
 */

export const MAX_VALUE_LENGTH = 500
export const MAX_DESCRIPTION_LENGTH = 1000
export const MAX_VALUES_PER_RULE = 20

// Control characters (except tab/newline, which collapseSpace folds) and bidi override characters.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g

/** Folds whitespace, strips control and bidi-override characters and caps the length. */
export function cleanText(input: string, maxLength: number = MAX_VALUE_LENGTH): string {
  return input.replace(UNSAFE_CHARS, '').replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

const FILE_LIKE_TLDS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'css', 'js', 'ico', 'pdf', 'woff', 'woff2', 'avif', 'mp4'])
const PLACEHOLDER_DOMAINS = new Set(['example.com', 'example.org', 'example.net', 'domain.com', 'email.com', 'yourdomain.com', 'sentry.io'])
// "%" is legal in theory but in practice only appears in broken URL-encoding, so it is not accepted.
const EMAIL_LOCAL = /^[a-z0-9._+'-]{1,64}$/i
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i

/** Lower-cased email, or null when it is not a plausible address. Also rejects image names like logo@2x.png. */
export function normalizeEmail(input: string): string | null {
  const value = cleanText(input, 254).replace(/^mailto:/i, '').split('?')[0]?.trim().toLowerCase() ?? ''
  const at = value.indexOf('@')
  if (at < 1 || at !== value.lastIndexOf('@')) return null
  const local = value.slice(0, at)
  const domain = value.slice(at + 1)
  if (!EMAIL_LOCAL.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null
  const labels = domain.split('.')
  if (labels.length < 2 || !labels.every((label) => DOMAIN_LABEL.test(label))) return null
  const tld = labels[labels.length - 1] ?? ''
  if (!/^[a-z]{2,24}$/.test(tld) || FILE_LIKE_TLDS.has(tld)) return null
  return value
}

/** True for addresses on reserved documentation domains (kept, but flagged by callers if they care). */
export function isPlaceholderEmail(email: string): boolean {
  return PLACEHOLDER_DOMAINS.has(email.slice(email.indexOf('@') + 1))
}

/**
 * International-style phone number: digits with an optional leading "+", 7 to 15 digits (E.164 allows 15).
 * Returns null for anything else, including dates and long ID-like numbers.
 */
export function normalizePhone(input: string): string | null {
  const raw = cleanText(input, 60).replace(/^tel:/i, '')
  if (!/^[+\d][\d\s().-]*$/.test(raw)) return null
  const plus = raw.startsWith('+') || raw.startsWith('00')
  const digits = raw.replace(/\D/g, '').replace(/^00/, '')
  if (digits.length < 7 || digits.length > 15) return null
  if (/^(\d)\1+$/.test(digits)) return null
  // Looks like a date or year range (2024-11-26, 1999-2024) rather than a phone number.
  if (/^\d{4}[-./ ]\d{1,2}[-./ ]\d{1,2}$/.test(raw) || /^\d{4}\s*-\s*\d{4}$/.test(raw)) return null
  return `${plus ? '+' : ''}${digits}`
}

/** http(s) URL without credentials, or null. Fragments are dropped. Relative values resolve against `base`. */
export function normalizeWebUrl(input: string, base?: string): string | null {
  const value = cleanText(input, 2048)
  if (value === '') return null
  try {
    const url = base ? new URL(value, base) : new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.username !== '' || url.password !== '' || url.hostname === '') return null
    url.hash = ''
    return url.href
  } catch {
    return null
  }
}

/** Display form of a website: origin only when the path is just "/". */
export function websiteOrigin(url: string): string | null {
  const normalized = normalizeWebUrl(url)
  return normalized === null ? null : new URL(normalized).origin
}

/**
 * Spreadsheet formula injection guard for CSV/XLSX exports (used by Stage 6 exports):
 * a cell that starts with = + - @ tab or CR is prefixed with an apostrophe so Excel treats it as text.
 */
export function neutralizeFormula(cell: string): string {
  // Leading spaces are skipped too: some spreadsheets ignore them before reading a formula.
  return /^[=+\-@\t\r]/.test(cell) || /^\s+[=+\-@]/.test(cell) ? `'${cell}` : cell
}
