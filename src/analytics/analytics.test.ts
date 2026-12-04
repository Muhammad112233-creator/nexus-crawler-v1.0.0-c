import { describe, expect, it } from 'vitest'
import { countryBubbles, KNOWN_COUNTRY_COUNT, locateCountry, project } from '@/analytics/geo'
import { buildCrawlGraph, pathToRoot } from '@/analytics/graph'
import { keywordStats } from '@/analytics/keyword-stats'
import { countBy, summarizeLeads, UNKNOWN } from '@/analytics/summary'
import type { PageResult } from '@/crawler/types'
import { ingestRecords } from '@/leads/dedupe'
import { defaultOptions, makeRecord } from '@/leads/helpers.test-util'

const leadsFrom = (inputs: Parameters<typeof makeRecord>[0][], keywords = defaultOptions().keywords) =>
  ingestRecords([], inputs.map((input) => makeRecord(input)), defaultOptions({ keywords })).leads

describe('countBy', () => {
  it('counts, sorts largest first and names the empty bucket honestly', () => {
    const rows = countBy(['a', 'b', 'a', null, '', 'c', 'a'], (x) => x)
    expect(rows).toEqual([
      { label: 'a', count: 3 },
      { label: UNKNOWN, count: 2 },
      { label: 'b', count: 1 },
      { label: 'c', count: 1 },
    ])
  })
  it('folds the tail into Other without losing a count', () => {
    const rows = countBy(['a', 'a', 'b', 'c', 'd', 'e'], (x) => x, 3)
    expect(rows).toHaveLength(3)
    expect(rows[2]).toEqual({ label: 'Other', count: 3 })
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(6)
  })
})

describe('geo', () => {
  it('recognises names, aliases and codes, and never guesses', () => {
    expect(locateCountry('Pakistan')?.name).toBe('Pakistan')
    expect(locateCountry('  UK ')?.name).toBe('United Kingdom')
    expect(locateCountry('the Netherlands')?.name).toBe('Netherlands')
    expect(locateCountry('USA')?.name).toBe('United States')
    expect(locateCountry('Türkiye')?.name).toBe('Turkey')
    expect(locateCountry('Atlantis')).toBeNull()
    expect(locateCountry('')).toBeNull()
    expect(locateCountry(null)).toBeNull()
    expect(KNOWN_COUNTRY_COUNT).toBeGreaterThan(100)
  })
  it('projects equirectangular, north up', () => {
    expect(project(0, 0, 360, 180)).toEqual({ x: 180, y: 90 })
    expect(project(90, -180, 360, 180)).toEqual({ x: 0, y: 0 })
    expect(project(-90, 180, 360, 180)).toEqual({ x: 360, y: 180 })
  })
  it('merges spellings, and separates "no country" from "country not recognised"', () => {
    const result = countryBubbles(['UK', 'United Kingdom', 'Pakistan', 'Atlantis', null, ''])
    expect(result.bubbles.map((b) => [b.name, b.count])).toEqual([['United Kingdom', 2], ['Pakistan', 1]])
    expect(result.notPlaced).toBe(1)
    expect(result.noCountry).toBe(2)
  })
})

describe('summarizeLeads', () => {
  const leads = leadsFrom(
    [
      { name: 'Acme', emails: ['a@acme.test'], country: 'UK', city: 'London', industry: 'Realty', url: 'http://one.test/a' },
      { name: 'Blue', emails: ['b@blue.test'], phones: ['+924235550100'], country: 'United Kingdom', industry: 'Bakery', url: 'http://one.test/b' },
      { name: 'Cedar', socials: [{ platform: 'facebook', url: 'https://www.facebook.com/cedar' }], country: 'Pakistan', url: 'https://www.facebook.com/cedar' },
      { name: 'Delta', url: 'http://two.test/d' },
    ],
    { primary: ['realty'], secondary: [], exact: [], negative: ['bakery'] },
  )
  const summary = summarizeLeads(leads)

  it('totals and contact coverage', () => {
    expect(summary.total).toBe(4)
    expect(summary.withEmail).toBe(2)
    expect(summary.withPhone).toBe(1)
    expect(summary.averageQuality).not.toBeNull()
  })
  it('merges country spellings and counts unknown honestly', () => {
    expect(summary.byCountry[0]).toEqual({ label: 'United Kingdom', count: 2 })
    expect(summary.byCountry.find((row) => row.label === UNKNOWN)?.count).toBe(1)
  })
  it('splits by where the page was found', () => {
    expect(summary.bySourceKind).toEqual([{ label: 'Web page', count: 3 }, { label: 'Facebook', count: 1 }])
    expect(summary.bySourceHost[0]).toEqual({ label: 'one.test', count: 2 })
    expect(summary.socialPresence).toEqual([{ label: 'Facebook', count: 1 }])
  })
  it('counts every relevance label, and the labels add up to the total', () => {
    expect(summary.relevance.relevant).toBe(1)
    expect(summary.relevance.excluded).toBe(1)
    expect(Object.values(summary.relevance).reduce((a, b) => a + b, 0)).toBe(4)
    expect(Object.values(summary.verification).reduce((a, b) => a + b, 0)).toBe(4)
    expect(Object.values(summary.review).reduce((a, b) => a + b, 0)).toBe(4)
  })
  it('handles no leads without dividing by zero', () => {
    const empty = summarizeLeads([])
    expect(empty.total).toBe(0)
    expect(empty.averageQuality).toBeNull()
    expect(empty.byCountry).toEqual([])
  })
})

describe('keywordStats', () => {
  const keywords = { primary: ['realty'], secondary: ['agent'], exact: ['real estate'], negative: ['bakery'] }
  const leads = leadsFrom(
    [
      { name: 'Acme Realty', description: 'A real estate agent', industry: 'Realty' },
      { name: 'Sunny Realty', description: 'Homes' },
      { name: 'Blue Bakery', industry: 'Bakery' },
      { name: 'Plain Co' },
    ],
    keywords,
  )
  it('counts leads per keyword and for the negative list', () => {
    const { stats, noMatch, empty } = keywordStats(leads, keywords)
    expect(empty).toBe(false)
    const find = (keyword: string) => stats.find((s) => s.keyword === keyword)?.leads
    expect(find('realty')).toBe(2)
    expect(find('real estate')).toBe(1)
    expect(find('agent')).toBe(1)
    expect(find('bakery')).toBe(1)
    expect(noMatch).toBe(1)
  })
  it('says so when there are no keywords', () => {
    expect(keywordStats(leads, { primary: [], secondary: [], exact: [], negative: [] }).empty).toBe(true)
  })
})

const page = (url: string, foundOn: string | null, depth: number, timestamp: number): PageResult => ({
  url, depth, foundOn, outcome: 'ok', status: 200, contentType: 'text/html', bytes: 10, durationMs: 1, title: null,
  linksFound: 0, linksQueued: 0, attempts: 1, timestamp,
})

describe('crawl graph', () => {
  // Newest first, like the crawl store.
  const pages = [
    page('http://s.test/b1', 'http://s.test/b', 2, 5),
    page('http://s.test/b', 'http://s.test/', 1, 4),
    page('http://s.test/a2', 'http://s.test/a', 2, 3),
    page('http://s.test/a1', 'http://s.test/a', 2, 3),
    page('http://s.test/a', 'http://s.test/', 1, 2),
    page('http://s.test/', null, 0, 1),
  ]
  const graph = buildCrawlGraph(pages)

  it('has one node per page and one edge per discovered page', () => {
    expect(graph.nodes).toHaveLength(6)
    expect(graph.edges).toHaveLength(5)
    expect(graph.totalPages).toBe(6)
    expect(graph.edges).toContainEqual({ from: 'http://s.test/a', to: 'http://s.test/a1' })
  })
  it('puts the single seed in the middle and deeper pages further out', () => {
    const at = (url: string) => graph.nodes.find((n) => n.url === url)!
    const centre = graph.size / 2
    expect(at('http://s.test/')).toMatchObject({ x: centre, y: centre })
    const dist = (url: string) => Math.hypot(at(url).x - centre, at(url).y - centre)
    expect(dist('http://s.test/a')).toBeGreaterThan(0)
    expect(dist('http://s.test/a1')).toBeGreaterThan(dist('http://s.test/a'))
  })
  it('keeps every node inside the drawing', () => {
    for (const node of graph.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.x).toBeLessThanOrEqual(graph.size)
      expect(node.y).toBeGreaterThanOrEqual(0)
      expect(node.y).toBeLessThanOrEqual(graph.size)
    }
  })
  it('is the same every time for the same pages', () => {
    expect(buildCrawlGraph(pages)).toEqual(graph)
  })
  it('traces a page back to the start', () => {
    expect(pathToRoot(graph, 'http://s.test/b1')).toEqual(['http://s.test/b1', 'http://s.test/b', 'http://s.test/'])
  })
  it('caps the number of nodes, keeps the shallowest and reports the real total', () => {
    const many = Array.from({ length: 300 }, (_, i) => page(`http://s.test/p${i}`, 'http://s.test/', 1, i + 2)).concat(page('http://s.test/', null, 0, 1))
    const capped = buildCrawlGraph(many.reverse(), 50)
    expect(capped.nodes).toHaveLength(50)
    expect(capped.totalPages).toBe(301)
    expect(capped.nodes.some((n) => n.url === 'http://s.test/')).toBe(true)
  })
  it('treats a page whose parent is not in the list as its own start, and survives a self-reference', () => {
    const g = buildCrawlGraph([page('http://s.test/x', 'http://gone.test/', 1, 2), page('http://s.test/y', 'http://s.test/y', 1, 1)])
    expect(g.nodes).toHaveLength(2)
    expect(g.edges).toHaveLength(0)
    for (const n of g.nodes) expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true)
  })
  it('handles no pages', () => {
    expect(buildCrawlGraph([])).toMatchObject({ nodes: [], edges: [], totalPages: 0 })
  })
})

describe('summary CSV', () => {
  it('lists every section, with formula protection and a BOM', async () => {
    const { buildSummaryCsv } = await import('@/analytics/summary-export')
    const keywords = { primary: ['=cmd'], secondary: [], exact: [], negative: [] }
    const leads = leadsFrom([{ name: 'Acme', country: 'UK', industry: '=SUM(A1)', emails: ['a@acme.test'] }], keywords)
    const csv = buildSummaryCsv(summarizeLeads(leads), keywordStats(leads, keywords))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.charCodeAt(1)).not.toBe(0xfeff)
    const rows = csv.slice(1).trim().split('\r\n').map((line) => line.split(','))
    expect(rows[0]).toEqual(['section', 'name', 'leads'])
    expect(rows.find((r) => r[0] === 'country')).toEqual(['country', 'United Kingdom', '1'])
    expect(rows.find((r) => r[0] === 'industry')?.[1]).toBe("'=SUM(A1)")
    expect(rows.find((r) => (r[0] ?? '').startsWith('keyword'))?.[1]).toBe("'=cmd")
    expect(rows.filter((r) => r[0] === 'relevance')).toHaveLength(5)
  })
})
