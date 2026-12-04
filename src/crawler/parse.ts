import { resolveLink } from '@/crawler/url'

/**
 * Inert HTML parsing. DOMParser builds a detached document: scripts are not executed, images and
 * iframes are not loaded, and nothing is attached to the app's own DOM. The result is only ever
 * read (attributes and text), never inserted into the page.
 */

export const MAX_LINKS_PER_PAGE = 2000
const MAX_TITLE_LENGTH = 300

export interface ParsedPage {
  doc: Document
  title: string | null
  /** The page carries <meta name="robots" content="nofollow"> (or "none"). */
  nofollow: boolean
}

export function parseHtml(html: string): ParsedPage {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const title = doc.title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH)
  return { doc, title: title === '' ? null : title, nofollow: hasMetaNofollow(doc) }
}

const ROBOTS_META_NAMES = new Set(['robots', 'nexuscrawler'])

function hasMetaNofollow(doc: Document): boolean {
  for (const meta of Array.from(doc.querySelectorAll('meta[name]'))) {
    if (!ROBOTS_META_NAMES.has((meta.getAttribute('name') ?? '').trim().toLowerCase())) continue
    const tokens = (meta.getAttribute('content') ?? '').toLowerCase().split(',').map((token) => token.trim())
    if (tokens.includes('nofollow') || tokens.includes('none')) return true
  }
  return false
}

/**
 * Absolute, normalized http(s) links in document order, de-duplicated, skipping links marked
 * rel="nofollow". `<base href>` is ignored on purpose (see resolveLink).
 */
export function extractLinks(doc: Document, pageUrl: string): string[] {
  const seen = new Set<string>()
  const links: string[] = []
  for (const anchor of Array.from(doc.querySelectorAll('a[href]'))) {
    const rel = (anchor.getAttribute('rel') ?? '').toLowerCase().split(/\s+/)
    if (rel.includes('nofollow')) continue
    const resolved = resolveLink(anchor.getAttribute('href') ?? '', pageUrl)
    if (resolved === null || seen.has(resolved)) continue
    seen.add(resolved)
    links.push(resolved)
    if (links.length >= MAX_LINKS_PER_PAGE) break
  }
  return links
}
