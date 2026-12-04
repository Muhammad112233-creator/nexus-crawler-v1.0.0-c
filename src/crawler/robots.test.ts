import { ALLOW_ALL, CRAWLER_TOKEN, isPathAllowed, parseRobots } from '@/crawler/robots'

const allowed = (text: string, path: string) => isPathAllowed(parseRobots(text), path)

describe('parseRobots', () => {
  it('allows everything when there are no rules or groups', () => {
    expect(parseRobots('')).toBe(ALLOW_ALL)
    expect(parseRobots('# just a comment\nSitemap: https://example.com/s.xml')).toBe(ALLOW_ALL)
    expect(allowed('', '/anything')).toBe(true)
  })

  it('applies the * group when no group names the crawler', () => {
    const text = 'User-agent: *\nDisallow: /private/'
    const policy = parseRobots(text)
    expect(policy.matchedAgent).toBe('*')
    expect(isPathAllowed(policy, '/private/a')).toBe(false)
    expect(isPathAllowed(policy, '/public/a')).toBe(true)
  })

  it('prefers a group that names our token over the * group', () => {
    const text = ['User-agent: *', 'Disallow: /', '', `User-agent: ${CRAWLER_TOKEN}`, 'Disallow: /admin/'].join('\n')
    const policy = parseRobots(text)
    expect(policy.matchedAgent).toBe(CRAWLER_TOKEN)
    expect(isPathAllowed(policy, '/page')).toBe(true)
    expect(isPathAllowed(policy, '/admin/x')).toBe(false)
  })

  it('matches agent names and field names case-insensitively', () => {
    expect(allowed('USER-AGENT: NexusCrawler\nDISALLOW: /x', '/x')).toBe(false)
  })

  it('shares one group between consecutive user-agent lines', () => {
    const text = 'User-agent: googlebot\nUser-agent: nexuscrawler\nDisallow: /shared'
    expect(allowed(text, '/shared')).toBe(false)
  })

  it('merges separate groups that name the same agent', () => {
    const text = 'User-agent: nexuscrawler\nDisallow: /a\n\nUser-agent: other\nDisallow: /z\n\nUser-agent: nexuscrawler\nDisallow: /b'
    expect(allowed(text, '/a')).toBe(false)
    expect(allowed(text, '/b')).toBe(false)
    expect(allowed(text, '/z')).toBe(true)
  })

  it('treats an empty Disallow as allow-all', () => {
    expect(allowed('User-agent: *\nDisallow:', '/anything')).toBe(true)
  })

  it('handles BOM, CRLF, comments and junk lines', () => {
    const text = '﻿User-agent: * # everyone\r\nDisallow: /secret # hidden\r\nthis line is junk\r\n\r\nAllow: /secret/ok'
    expect(allowed(text, '/secret')).toBe(false)
    expect(allowed(text, '/secret/ok')).toBe(true)
  })

  it('ignores rules that appear before any user-agent line', () => {
    expect(allowed('Disallow: /\nUser-agent: *\nDisallow: /b', '/a')).toBe(true)
  })
})

describe('isPathAllowed', () => {
  it('uses the longest matching pattern, and Allow wins ties', () => {
    const text = 'User-agent: *\nDisallow: /dir/\nAllow: /dir/open.html\nDisallow: /tie\nAllow: /tie'
    expect(allowed(text, '/dir/closed.html')).toBe(false)
    expect(allowed(text, '/dir/open.html')).toBe(true)
    expect(allowed(text, '/tie')).toBe(true)
  })

  it('supports * wildcards and the $ end anchor', () => {
    const text = 'User-agent: *\nDisallow: /*.pdf$\nDisallow: /search*q=\nDisallow: /exact$'
    expect(allowed(text, '/files/a.pdf')).toBe(false)
    expect(allowed(text, '/files/a.pdf?download=1')).toBe(true)
    expect(allowed(text, '/files/a.pdfx')).toBe(true)
    expect(allowed(text, '/search/results?q=shoes')).toBe(false)
    expect(allowed(text, '/exact')).toBe(false)
    expect(allowed(text, '/exact/more')).toBe(true)
  })

  it('matches against path plus query', () => {
    expect(allowed('User-agent: *\nDisallow: /a?secret=', '/a?secret=1')).toBe(false)
    expect(allowed('User-agent: *\nDisallow: /a?secret=', '/a?public=1')).toBe(true)
  })

  it('treats regex metacharacters in patterns literally', () => {
    const text = 'User-agent: *\nDisallow: /a.b(c)+[d]'
    expect(allowed(text, '/a.b(c)+[d]')).toBe(false)
    expect(allowed(text, '/aXb(c)+[d]')).toBe(true)
  })

  it('always allows /robots.txt itself', () => {
    expect(allowed('User-agent: *\nDisallow: /', '/robots.txt')).toBe(true)
    expect(allowed('User-agent: *\nDisallow: /', '/')).toBe(false)
  })

  it('disallow-all blocks every path', () => {
    for (const path of ['/', '/a', '/a/b?c=d']) expect(allowed('User-agent: *\nDisallow: /', path)).toBe(false)
  })
})

describe('crawl-delay', () => {
  it('reads the delay for the matching group', () => {
    expect(parseRobots('User-agent: *\nCrawl-delay: 5').crawlDelaySeconds).toBe(5)
    expect(parseRobots('User-agent: *\nCrawl-delay: 0.5').crawlDelaySeconds).toBe(0.5)
  })

  it('caps very large delays and ignores invalid values', () => {
    expect(parseRobots('User-agent: *\nCrawl-delay: 99999').crawlDelaySeconds).toBe(60)
    expect(parseRobots('User-agent: *\nCrawl-delay: soon').crawlDelaySeconds).toBeNull()
    expect(parseRobots('User-agent: *\nCrawl-delay: -4').crawlDelaySeconds).toBeNull()
  })

  it('uses only the delay of the group that applies to us', () => {
    const text = 'User-agent: other\nCrawl-delay: 30\n\nUser-agent: *\nCrawl-delay: 2'
    expect(parseRobots(text).crawlDelaySeconds).toBe(2)
  })
})

describe('hostile input', () => {
  it('drops patterns with excessive wildcards and over-long patterns', () => {
    const text = `User-agent: *\nDisallow: /${'*a'.repeat(50)}\nDisallow: /${'a'.repeat(2000)}\nDisallow: /ok`
    const policy = parseRobots(text)
    expect(policy.rules.map((rule) => rule.pattern)).toEqual(['/ok'])
  })

  it('matches quickly against a pattern that would make a regex backtrack exponentially', () => {
    const text = `User-agent: *\nDisallow: /${'*a'.repeat(10)}b\nDisallow: /*a*a*a*a*a*a*a*a*a*a$`
    const policy = parseRobots(text)
    const start = performance.now()
    expect(isPathAllowed(policy, `/${'a'.repeat(2000)}`)).toBe(false)
    // Ends in "c", so the $-anchored rule cannot match, and no "b" exists for the other rule.
    expect(isPathAllowed(policy, `/${'a'.repeat(2000)}c`)).toBe(true)
    expect(isPathAllowed(policy, `/${'a'.repeat(5)}`)).toBe(true)
    expect(performance.now() - start).toBeLessThan(500)
  })

  it('anchored patterns cannot reuse the same characters twice', () => {
    expect(allowed('User-agent: *\nDisallow: /ab*ba$', '/aba')).toBe(true)
    expect(allowed('User-agent: *\nDisallow: /ab*ba$', '/abba')).toBe(false)
    expect(allowed('User-agent: *\nDisallow: /a*b*c', '/a-c-b')).toBe(true)
    expect(allowed('User-agent: *\nDisallow: /a*b*c', '/a-b-c')).toBe(false)
  })

  it('caps the number of rules', () => {
    const lines = ['User-agent: *']
    for (let index = 0; index < 12_000; index += 1) lines.push(`Disallow: /p${index}`)
    expect(parseRobots(lines.join('\n')).rules).toHaveLength(10_000)
  })
})
