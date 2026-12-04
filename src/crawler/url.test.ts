import {
  classifyHost,
  getOrigin,
  hasSkippedExtension,
  isSameOrigin,
  MAX_URL_LENGTH,
  normalizeUrl,
  parseOrigin,
  parseSeedUrl,
  pathAndQuery,
  resolveLink,
} from '@/crawler/url'

describe('parseSeedUrl', () => {
  it('accepts http and https URLs and returns the normalized form', () => {
    const result = parseSeedUrl('  HTTPS://Example.COM:443/Path?b=2&a=1#frag  ')
    expect(result).toMatchObject({ ok: true, normalized: 'https://example.com/Path?a=1&b=2' })
  })

  it.each([
    ['', 'Enter a URL.'],
    ['   ', 'Enter a URL.'],
    ['example.com', 'Start it with http:// or https://'],
    ['not a url', 'Not a valid URL'],
    ['ftp://example.com/file', 'Only http:// and https://'],
    ['javascript:alert(1)', 'Only http:// and https://'],
    ['file:///etc/passwd', 'Only http:// and https://'],
    ['data:text/html,<h1>x</h1>', 'Only http:// and https://'],
    ['https://user:pass@example.com/', 'username or password'],
    ['https://user@example.com/', 'username or password'],
  ])('rejects %j', (input, message) => {
    const result = parseSeedUrl(input)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain(message)
  })

  it('rejects URLs longer than the limit', () => {
    const result = parseSeedUrl(`https://example.com/${'a'.repeat(MAX_URL_LENGTH)}`)
    expect(result.ok).toBe(false)
  })

  it('parses origins and ignores any path', () => {
    expect(parseOrigin('https://example.com/some/path?x=1')).toEqual({ ok: true, origin: 'https://example.com' })
    expect(parseOrigin('http://localhost:4400/')).toEqual({ ok: true, origin: 'http://localhost:4400' })
    expect(parseOrigin('mailto:a@b.c').ok).toBe(false)
  })
})

describe('normalizeUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com/'],
    ['https://EXAMPLE.com/a#section', 'https://example.com/a'],
    ['http://example.com:80/a', 'http://example.com/a'],
    ['https://example.com:8443/a', 'https://example.com:8443/a'],
    ['https://example.com./a', 'https://example.com/a'],
    ['https://example.com/a/./b/../c', 'https://example.com/a/c'],
    ['https://example.com/a?utm_source=x&b=2&a=1&fbclid=z', 'https://example.com/a?a=1&b=2'],
    ['https://example.com/a?utm_source=x', 'https://example.com/a'],
    ['https://example.com/a?', 'https://example.com/a'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeUrl(input)).toBe(expected)
  })

  it('treats parameter order, tracking parameters and fragments as the same page', () => {
    const variants = [
      'https://example.com/p?a=1&b=2',
      'https://example.com/p?b=2&a=1',
      'https://example.com/p?b=2&a=1&utm_campaign=spring#top',
    ]
    expect(new Set(variants.map((variant) => normalizeUrl(variant))).size).toBe(1)
  })

  it('keeps meaningful differences', () => {
    expect(normalizeUrl('https://example.com/a')).not.toBe(normalizeUrl('https://example.com/a/'))
    expect(normalizeUrl('https://example.com/a?id=1')).not.toBe(normalizeUrl('https://example.com/a?id=2'))
    expect(normalizeUrl('http://example.com/')).not.toBe(normalizeUrl('https://example.com/'))
  })

  it('returns null for non-http(s) and malformed input', () => {
    expect(normalizeUrl('mailto:a@b.c')).toBeNull()
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('::::')).toBeNull()
  })

  it('strips credentials if any slip through', () => {
    expect(normalizeUrl('https://user:pw@example.com/')).toBe('https://example.com/')
  })
})

describe('origins', () => {
  it('compares scheme, host and port', () => {
    expect(isSameOrigin('https://example.com/a', 'https://example.com/b')).toBe(true)
    expect(isSameOrigin('https://example.com/a', 'http://example.com/a')).toBe(false)
    expect(isSameOrigin('https://example.com/a', 'https://www.example.com/a')).toBe(false)
    expect(isSameOrigin('https://example.com/a', 'https://example.com:8443/a')).toBe(false)
    expect(isSameOrigin('nope', 'https://example.com')).toBe(false)
    expect(getOrigin('https://example.com:8443/x')).toBe('https://example.com:8443')
    expect(getOrigin('nope')).toBeNull()
  })

  it('extracts path and query', () => {
    expect(pathAndQuery('https://example.com/a/b?x=1')).toBe('/a/b?x=1')
    expect(pathAndQuery('https://example.com')).toBe('/')
  })
})

describe('resolveLink', () => {
  const base = 'https://example.com/dir/page.html'

  it('resolves relative links against the page URL', () => {
    expect(resolveLink('other.html', base)).toBe('https://example.com/dir/other.html')
    expect(resolveLink('/root', base)).toBe('https://example.com/root')
    expect(resolveLink('../up', base)).toBe('https://example.com/up')
    expect(resolveLink('//cdn.example.org/x', base)).toBe('https://cdn.example.org/x')
    expect(resolveLink('https://example.com/a#x', base)).toBe('https://example.com/a')
  })

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'mailto:a@b.c',
    'tel:+123456',
    'data:text/html,hi',
    'blob:https://example.com/x',
    'ftp://example.com/file',
    'file:///etc/passwd',
    '#top',
    '',
    '   ',
  ])('ignores %j', (href) => {
    expect(resolveLink(href, base)).toBeNull()
  })
})

describe('hasSkippedExtension', () => {
  it.each(['/a/photo.JPG', '/brochure.pdf', '/x.zip', '/app.js', '/feed.xml', '/a/b/c.woff2'])('skips %s', (path) => {
    expect(hasSkippedExtension(path)).toBe(true)
  })

  it.each(['/', '/about', '/about.html', '/page.php', '/team/', '/v1.2/docs', '/.hidden', '/file.'])(
    'keeps %s',
    (path) => {
      expect(hasSkippedExtension(path)).toBe(false)
    },
  )
})

describe('classifyHost', () => {
  it.each([
    ['localhost', 'loopback'],
    ['app.localhost', 'loopback'],
    ['127.0.0.1', 'loopback'],
    ['127.5.5.5', 'loopback'],
    ['[::1]', 'loopback'],
    ['10.1.2.3', 'private'],
    ['172.16.0.1', 'private'],
    ['172.31.255.255', 'private'],
    ['172.32.0.1', 'public'],
    ['192.168.1.1', 'private'],
    ['169.254.169.254', 'private'],
    ['100.64.0.1', 'private'],
    ['0.0.0.0', 'private'],
    ['printer.local', 'private'],
    ['intranet.internal', 'private'],
    ['[fd00::1]', 'private'],
    ['[fe80::1]', 'private'],
    ['[::ffff:127.0.0.1]', 'loopback'],
    ['[::ffff:7f00:1]', 'loopback'],
    ['[::ffff:a00:1]', 'private'],
    ['8.8.8.8', 'public'],
    ['example.com', 'public'],
    ['[2001:db8::1]', 'public'],
  ])('%s is %s', (host, expected) => {
    expect(classifyHost(host)).toBe(expected)
  })

  it('classifies hostnames as the URL parser normalises them', () => {
    expect(classifyHost(new URL('http://2130706433/').hostname)).toBe('loopback')
    expect(classifyHost(new URL('http://0x7f.1/').hostname)).toBe('loopback')
  })
})
