import { beforeEach, describe, expect, it } from 'vitest'
import { briefTitle, DEFAULT_BRIEF, hasSearchTerms, normalizeBrief, placeText, type DiscoveryBrief } from '@/discovery/brief'
import { platformOfUrl } from '@/discovery/platforms'
import { buildQuery, buildSearchLinks, engineUrl, languageCode, MAX_QUERY_LENGTH } from '@/discovery/search-links'
import { SOURCES, sourceById } from '@/discovery/sources'
import { extractUrls, MAX_LISTED_URLS } from '@/discovery/url-list'
import { DISCOVERY_KEY, MAX_SAVED_BRIEFS, useDiscoveryStore } from '@/store/discovery-store'

const brief = (patch: Partial<DiscoveryBrief> = {}): DiscoveryBrief => ({
  ...DEFAULT_BRIEF,
  keywords: { primary: ['real estate', 'realty'], secondary: [], exact: ['property dealer'], negative: ['jobs'] },
  scope: 'country',
  country: 'Pakistan',
  city: 'Lahore',
  ...patch,
})

describe('platforms', () => {
  it('matches hosts and subdomains, not look-alikes', () => {
    expect(platformOfUrl('https://www.facebook.com/acme')).toBe('facebook')
    expect(platformOfUrl('https://m.instagram.com/acme')).toBe('instagram')
    expect(platformOfUrl('https://twitter.com/acme')).toBe('x')
    expect(platformOfUrl('https://youtu.be/abc')).toBe('youtube')
    expect(platformOfUrl('https://notfacebook.com/')).toBeNull()
    expect(platformOfUrl('https://facebook.com.evil.test/')).toBeNull()
    expect(platformOfUrl('javascript:alert(1)')).toBeNull()
    expect(platformOfUrl('not a url')).toBeNull()
  })
})

describe('source catalog', () => {
  it('never marks a social platform or search engine as crawlable', () => {
    for (const source of SOURCES) {
      if (source.group === 'social' || source.group === 'search-engine') expect(source.access).toBe('link-only')
      expect(source.reason.length).toBeGreaterThan(20)
    }
  })
  it('covers every platform the spec names, each with a reason', () => {
    for (const id of ['facebook', 'instagram', 'linkedin', 'x', 'youtube', 'tiktok', 'pinterest', 'reddit', 'google']) expect(sourceById(id)).toBeDefined()
  })
  it('does not claim a free official API for social platforms', () => {
    expect(sourceById('facebook')?.reason).toMatch(/may cost money|approved app/)
    expect(sourceById('youtube')?.reason).toMatch(/your own API key/)
  })
})

describe('brief', () => {
  it('normalizes untrusted input to safe values', () => {
    const clean = normalizeBrief({ scope: 'moon', sources: ['google', 'nonsense', 5, 'google'], engine: 'evil', maxResults: 999999, maxDepth: -4, requestDelayMs: 'x', country: 'P\u0000akistan', keywords: { primary: ['a', 5] } })
    expect(clean.scope).toBe('worldwide')
    expect(clean.sources).toEqual(['google'])
    expect(clean.engine).toBe('google')
    expect(clean.maxResults).toBe(2000)
    expect(clean.maxDepth).toBe(0)
    expect(clean.requestDelayMs).toBe(DEFAULT_BRIEF.requestDelayMs)
    expect(clean.country).not.toContain('\u0000')
    expect(clean.keywords.primary).toEqual(['a'])
    expect(normalizeBrief(null)).toEqual(normalizeBrief(undefined))
  })
  it('titles and places', () => {
    expect(placeText(brief())).toBe('Lahore Pakistan')
    expect(placeText(brief({ scope: 'region', region: 'Punjab' }))).toBe('Punjab Pakistan')
    expect(placeText(brief({ scope: 'worldwide' }))).toBe('')
    expect(briefTitle(brief())).toBe('real estate, realty, property dealer in Lahore Pakistan')
    expect(briefTitle(DEFAULT_BRIEF)).toBe('No keywords (worldwide)')
    expect(hasSearchTerms(DEFAULT_BRIEF)).toBe(false)
  })
})

describe('search links', () => {
  it('builds a readable query with OR, exact phrases, place and negatives', () => {
    expect(buildQuery(brief())).toBe('("real estate" OR realty) "property dealer" Lahore Pakistan -jobs')
    expect(buildQuery(brief(), 'facebook.com')).toBe('("real estate" OR realty) "property dealer" Lahore Pakistan site:facebook.com -jobs')
  })
  it('strips search operators from keywords so they cannot change the query', () => {
    const q = buildQuery(brief({ keywords: { primary: ['site:evil.test', '"quoted"', '(x)'], secondary: [], exact: [], negative: [] }, scope: 'worldwide' }))
    expect(q).not.toMatch(/site:evil/)
    expect(q.match(/"/g) ?? []).toHaveLength(0)
    expect(q).not.toContain('()')
  })
  it('limits query length', () => {
    const long = { primary: Array.from({ length: 30 }, (_, i) => `keyword-number-${i}-padding`), secondary: [], exact: [], negative: [] }
    expect(buildQuery(brief({ keywords: long })).length).toBeLessThanOrEqual(MAX_QUERY_LENGTH)
  })
  it('falls back to supporting terms when there are no primary or exact ones', () => {
    expect(buildQuery(brief({ keywords: { primary: [], secondary: ['clinic', 'dental'], exact: [], negative: [] }, scope: 'worldwide' }))).toBe('(clinic OR dental)')
  })
  it('encodes engine links and the language', () => {
    expect(engineUrl('google', 'a b&c', 'Urdu')).toBe('https://www.google.com/search?q=a%20b%26c&hl=ur')
    expect(engineUrl('bing', 'x')).toBe('https://www.bing.com/search?q=x')
    expect(engineUrl('duckduckgo', 'x')).toBe('https://duckduckgo.com/?q=x')
    expect(languageCode('English')).toBe('en')
    expect(languageCode('fr')).toBe('fr')
    expect(languageCode('Klingon')).toBeNull()
  })
  it('makes links only for link-only sources and only when there are search terms', () => {
    const links = buildSearchLinks(brief({ sources: ['websites', 'datasets', 'google', 'linkedin', 'tiktok'], engine: 'bing' }))
    expect(links.map((l) => l.sourceId)).toEqual(['google', 'linkedin', 'tiktok'])
    expect(links[0]?.url.startsWith('https://www.google.com/search?q=')).toBe(true)
    expect(links[1]?.url.startsWith('https://www.bing.com/search?q=')).toBe(true)
    expect(decodeURIComponent(links[1]?.url ?? '')).toContain('site:linkedin.com/company')
    expect(buildSearchLinks(DEFAULT_BRIEF)).toEqual([])
  })
})

describe('url list', () => {
  it('keeps unique http(s) addresses and splits off social platforms', () => {
    const result = extractUrls(
      'See https://acme.test/about, https://acme.test/about#team and https://www.facebook.com/acme.\nftp://files.test/x javascript:alert(1) https://user:pw@secret.test/ "https://blue.test/"',
    )
    expect(result.crawlable).toEqual(['https://acme.test/about', 'https://blue.test/'])
    expect(result.openYourself).toEqual([{ url: 'https://www.facebook.com/acme', platform: 'facebook', label: 'Facebook' }])
    expect(result.rejected).toBe(2)
  })
  it('reads a CSV column or JSON text', () => {
    expect(extractUrls('name,url\nAcme,https://acme.test/\nBlue,https://blue.test/x').crawlable).toHaveLength(2)
    expect(extractUrls('{"sites":["https://a.test/","https://b.test/"]}').crawlable).toEqual(['https://a.test/', 'https://b.test/'])
  })
  it('caps the list and counts what was dropped', () => {
    const text = Array.from({ length: MAX_LISTED_URLS + 20 }, (_, i) => `https://s${i}.test/`).join('\n')
    const result = extractUrls(text)
    expect(result.crawlable).toHaveLength(MAX_LISTED_URLS)
    expect(result.dropped).toBe(20)
  })
  it('returns nothing for text without addresses', () => {
    expect(extractUrls('just words')).toEqual({ crawlable: [], openYourself: [], rejected: 0, dropped: 0 })
  })
})

describe('discovery store', () => {
  beforeEach(() => {
    window.localStorage.removeItem(DISCOVERY_KEY)
    useDiscoveryStore.getState().reset()
  })
  it('saves plans newest first, with a title, and caps the history', () => {
    const store = useDiscoveryStore.getState()
    store.save(brief(), 1)
    for (let i = 0; i < MAX_SAVED_BRIEFS + 3; i += 1) useDiscoveryStore.getState().save(brief({ city: `City${i}` }), 2 + i)
    const { history } = useDiscoveryStore.getState()
    expect(history).toHaveLength(MAX_SAVED_BRIEFS)
    expect(history[0]?.title).toContain(`City${MAX_SAVED_BRIEFS + 2}`)
  })
  it('removes one plan or all', () => {
    const a = useDiscoveryStore.getState().save(brief(), 1)
    useDiscoveryStore.getState().save(brief({ city: 'Karachi' }), 2)
    useDiscoveryStore.getState().remove(a.id)
    expect(useDiscoveryStore.getState().history).toHaveLength(1)
    useDiscoveryStore.getState().clearHistory()
    expect(useDiscoveryStore.getState().history).toEqual([])
  })
  it('validates the draft on every change', () => {
    useDiscoveryStore.getState().setDraft({ maxResults: 9_999_999 })
    expect(useDiscoveryStore.getState().draft.maxResults).toBe(2000)
  })
})
