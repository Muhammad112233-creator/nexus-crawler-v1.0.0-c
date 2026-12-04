/**
 * URL validation and normalization for the crawler.
 *
 * Security note: `classifyHost` only recognises IP literals and well-known local names.
 * A public-looking hostname can still resolve to a private address (DNS rebinding), and
 * browser code cannot see DNS answers, so this is a warning aid, NOT a protection.
 */

export const MAX_URL_LENGTH = 2048

const TRACKING_PARAMS = /^(utm_[a-z0-9_]+|fbclid|gclid|msclkid|mc_cid|mc_eid|_ga|igshid)$/i

export type UrlParseResult = { ok: true; url: URL; normalized: string } | { ok: false; error: string }

export type OriginParseResult = { ok: true; origin: string } | { ok: false; error: string }

function isHttp(url: URL): boolean {
  return url.protocol === 'http:' || url.protocol === 'https:'
}

/** Validates a user-entered seed URL. Only absolute http(s) URLs without credentials are accepted. */
export function parseSeedUrl(input: string): UrlParseResult {
  const trimmed = input.trim()
  if (trimmed === '') return { ok: false, error: 'Enter a URL.' }
  if (trimmed.length > MAX_URL_LENGTH) return { ok: false, error: `URL is longer than ${MAX_URL_LENGTH} characters.` }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, error: 'Not a valid URL. Start it with http:// or https://.' }
  }
  if (!isHttp(url)) return { ok: false, error: 'Only http:// and https:// addresses are supported.' }
  if (url.username !== '' || url.password !== '') {
    return { ok: false, error: 'URLs with a username or password are not allowed. Credentials are never sent.' }
  }
  if (url.hostname === '') return { ok: false, error: 'The URL has no host name.' }

  const normalized = normalizeUrl(url)
  if (normalized === null) return { ok: false, error: 'Not a valid URL.' }
  return { ok: true, url: new URL(normalized), normalized }
}

/** Parses an allow-list entry such as "https://example.com" (a path, if present, is ignored). */
export function parseOrigin(input: string): OriginParseResult {
  const parsed = parseSeedUrl(input)
  if (!parsed.ok) return parsed
  return { ok: true, origin: parsed.url.origin }
}

/**
 * Canonical form used for de-duplication: fragment removed, tracking parameters dropped,
 * remaining query parameters sorted, trailing dot removed from the host. Returns null for
 * anything that is not http(s). Sorting parameters assumes the server ignores their order.
 */
export function normalizeUrl(input: string | URL): string | null {
  let url: URL
  try {
    url = new URL(typeof input === 'string' ? input : input.href)
  } catch {
    return null
  }
  if (!isHttp(url)) return null

  url.hash = ''
  url.username = ''
  url.password = ''
  url.hostname = url.hostname.replace(/\.$/, '')

  const kept = [...url.searchParams.entries()].filter(([key]) => !TRACKING_PARAMS.test(key))
  kept.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  url.search = kept.length === 0 ? '' : new URLSearchParams(kept).toString()
  return url.href
}

export function getOrigin(url: string): string | null {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

export function isSameOrigin(a: string, b: string): boolean {
  const first = getOrigin(a)
  return first !== null && first === getOrigin(b)
}

/** path + query, the part robots.txt rules are matched against. */
export function pathAndQuery(url: string): string {
  const parsed = new URL(url)
  return `${parsed.pathname}${parsed.search}`
}

/**
 * Resolves an href found on a page to a normalized absolute http(s) URL, or null for
 * mailto:, javascript:, data:, tel:, fragments-only and anything malformed.
 * `<base href>` is deliberately ignored so a page cannot redirect the crawler's link resolution.
 */
export function resolveLink(href: string, baseUrl: string): string | null {
  const value = href.trim()
  if (value === '' || value.startsWith('#') || value.length > MAX_URL_LENGTH) return null
  let resolved: URL
  try {
    resolved = new URL(value, baseUrl)
  } catch {
    return null
  }
  if (!isHttp(resolved)) return null
  return normalizeUrl(resolved)
}

const SKIPPED_EXTENSIONS = new Set([
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'svg', 'ico', 'bmp', 'tiff',
  'mp3', 'wav', 'ogg', 'flac', 'aac', 'mp4', 'webm', 'mov', 'avi', 'mkv', 'wmv',
  'zip', 'gz', 'tgz', 'rar', '7z', 'tar', 'bz2', 'xz',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'csv',
  'exe', 'msi', 'dmg', 'pkg', 'apk', 'iso', 'bin',
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  'css', 'js', 'mjs', 'map', 'json', 'xml', 'rss', 'atom', 'txt',
])

/** True for paths that point at files that are clearly not HTML pages. */
export function hasSkippedExtension(pathname: string): boolean {
  const lastSegment = pathname.split('/').pop() ?? ''
  const dot = lastSegment.lastIndexOf('.')
  if (dot <= 0 || dot === lastSegment.length - 1) return false
  return SKIPPED_EXTENSIONS.has(lastSegment.slice(dot + 1).toLowerCase())
}

export type HostClass = 'loopback' | 'private' | 'public'

function classifyIpv4(parts: number[]): HostClass {
  const [a = 0, b = 0] = parts
  if (a === 127) return 'loopback'
  if (a === 10 || a === 0) return 'private'
  if (a === 172 && b >= 16 && b <= 31) return 'private'
  if (a === 192 && b === 168) return 'private'
  if (a === 169 && b === 254) return 'private'
  if (a === 100 && b >= 64 && b <= 127) return 'private'
  return 'public'
}

/** Best-effort classification of a hostname. See the module note: this is advice, not protection. */
export function classifyHost(hostname: string): HostClass {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
  if (host === 'localhost' || host.endsWith('.localhost')) return 'loopback'
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan') || host.endsWith('.home.arpa')) {
    return 'private'
  }

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (ipv4) return classifyIpv4(ipv4.slice(1).map(Number))

  if (host.includes(':')) {
    if (host === '::1' || host === '::') return 'loopback'
    const mapped = /^::ffff:(?:(\d+)\.(\d+)\.(\d+)\.(\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(host)
    if (mapped) {
      if (mapped[1] !== undefined) return classifyIpv4([mapped[1], mapped[2], mapped[3], mapped[4]].map(Number))
      const high = Number.parseInt(mapped[5] ?? '0', 16)
      const low = Number.parseInt(mapped[6] ?? '0', 16)
      return classifyIpv4([high >> 8, high & 255, low >> 8, low & 255])
    }
    if (/^f[cd]/.test(host) || /^fe[89ab]/.test(host)) return 'private'
  }
  return 'public'
}
