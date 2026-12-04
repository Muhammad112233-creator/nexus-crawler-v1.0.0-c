import { classifySocialUrl, findEmailsInText, findPhonesInText, nameFromTitle, readJsonLd, readLinks, readMeta, visibleText } from '@/extraction/builtins'
import { loadFixture, parse } from '@/extraction/helpers.test-util'

describe('visibleText', () => {
  it('excludes script, style and template content', () => {
    const doc = parse('<p>Hello</p><script>leak@evil.example</script><style>s@evil.example{}</style><template>t@evil.example</template><textarea>x@evil.example</textarea><noscript>n@evil.example</noscript>')
    const text = visibleText(doc)
    expect(text).toContain('Hello')
    expect(text).not.toContain('evil.example')
  })
  it('is capped for huge pages', () => {
    const doc = parse(`<p>${'word '.repeat(200_000)}</p>`)
    expect(visibleText(doc).length).toBeLessThanOrEqual(300_000)
  })
})

describe('numbers in neighbouring elements', () => {
  it('are never joined into one phone number', () => {
    const doc = parse('<p><a href="tel:+924235550100">+92 42 3555 0100</a></p><address>12 Main Boulevard</address><p>7 Park Road</p>')
    expect(findPhonesInText(visibleText(doc))).toEqual(['+924235550100'])
  })
})

describe('findEmailsInText', () => {
  it('finds addresses next to punctuation and removes duplicates', () => {
    expect(findEmailsInText('Mail (info@acme.example), or INFO@acme.example. Also: sales@acme.example!')).toEqual(['info@acme.example', 'sales@acme.example'])
  })
  it('ignores stray @ signs and image names', () => {
    expect(findEmailsInText('@everyone @ home logo@2x.png a@b')).toEqual([])
  })
  it('stays fast on pathological input', () => {
    const start = performance.now()
    findEmailsInText('@'.repeat(50_000))
    findEmailsInText('a'.repeat(100_000) + '@' + 'b'.repeat(100_000))
    findEmailsInText('a@'.repeat(50_000))
    expect(performance.now() - start).toBeLessThan(1500)
  })
  it('caps how many addresses one page can yield', () => {
    const text = Array.from({ length: 100 }, (_, i) => `user${i}@acme.example`).join(' ')
    expect(findEmailsInText(text)).toHaveLength(25)
  })
})

describe('findPhonesInText', () => {
  it('finds formatted numbers and ignores dates, years and long ids', () => {
    expect(findPhonesInText('Call +92 300 1234567 or 042 3555 0100. Founded 1999-2004, on 2024-11-26. Order 123456789012345678.')).toEqual(['+923001234567', '04235550100'])
  })
  it('stays fast on long digit runs', () => {
    const start = performance.now()
    findPhonesInText('1 '.repeat(50_000))
    findPhonesInText('('.repeat(50_000) + '1'.repeat(50_000))
    expect(performance.now() - start).toBeLessThan(1500)
  })
})

describe('classifySocialUrl', () => {
  it.each([
    ['https://www.facebook.com/acmerealty/', 'facebook', 'https://www.facebook.com/acmerealty'],
    ['https://m.facebook.com/acmerealty?ref=x', 'facebook', 'https://www.facebook.com/acmerealty'],
    ['https://www.facebook.com/profile.php?id=1000123456789', 'facebook', 'https://www.facebook.com/profile.php?id=1000123456789'],
    ['https://instagram.com/acme.realty/?hl=en', 'instagram', 'https://www.instagram.com/acme.realty'],
    ['https://www.linkedin.com/company/acme-realty/about/', 'linkedin', 'https://www.linkedin.com/company/acme-realty'],
    ['https://twitter.com/acmerealty', 'x', 'https://x.com/acmerealty'],
    ['https://www.youtube.com/@acmerealty', 'youtube', 'https://www.youtube.com/@acmerealty'],
    ['https://www.youtube.com/channel/UC123', 'youtube', 'https://www.youtube.com/channel/UC123'],
    ['https://www.tiktok.com/@acme', 'tiktok', 'https://www.tiktok.com/@acme'],
    ['https://www.pinterest.com/acme/', 'pinterest', 'https://www.pinterest.com/acme'],
    ['https://www.reddit.com/r/lahore/comments/abc', 'reddit', 'https://www.reddit.com/r/lahore'],
  ])('accepts %s', (input, platform, canonical) => {
    expect(classifySocialUrl(input)).toEqual({ platform, url: canonical })
  })
  it.each([
    'https://www.facebook.com/sharer/sharer.php?u=x', 'https://www.facebook.com/', 'https://twitter.com/intent/tweet?text=hi', 'https://x.com/share',
    'https://www.instagram.com/p/ABC123/', 'https://www.linkedin.com/sharing/share-offsite/', 'https://www.linkedin.com/in/', 'https://youtu.be/abc',
    'https://www.tiktok.com/discover', 'https://notfacebook.com/acme', 'https://facebook.com.evil.example/acme', 'javascript:alert(1)',
    'https://user:pass@www.facebook.com/acme', 'https://www.pinterest.com/pin/123/',
  ])('rejects %s', (input) => {
    expect(classifySocialUrl(input)).toBeNull()
  })
  it('resolves relative links against the page', () => {
    expect(classifySocialUrl('/acme', 'https://www.facebook.com/page')).toEqual({ platform: 'facebook', url: 'https://www.facebook.com/acme' })
  })
})

describe('readLinks', () => {
  it('reads mailto (several addresses, encoding), tel and social links', () => {
    const doc = parse(`
      <a href="mailto:a@acme.example,B@acme.example?subject=x">m</a>
      <a href="MAILTO:%63%40acme.example">enc</a>
      <a href="mailto:">empty</a>
      <a href="tel:+92%20300%201234567">t</a>
      <a href="tel:abc">bad</a>
      <a href="https://x.com/acme">x</a><a href="https://x.com/acme">dup</a>`)
    const links = readLinks(doc, 'https://acme.example/')
    expect(links.emails).toEqual(['a@acme.example', 'b@acme.example', 'c@acme.example'])
    expect(links.phones).toEqual(['+923001234567'])
    expect(links.socials).toEqual([{ platform: 'x', url: 'https://x.com/acme' }])
  })
  it('survives malformed percent-encoding', () => {
    expect(readLinks(parse('<a href="mailto:%E0%A4%A@acme.example">x</a>'), 'https://a.example/').emails).toEqual([])
  })
})

describe('readJsonLd', () => {
  const doc = loadFixture('rich-business.html')
  it('reads businesses from @graph and ignores people and websites', () => {
    const businesses = readJsonLd(doc)
    expect(businesses).toHaveLength(1)
    expect(businesses[0]).toMatchObject({
      name: 'Acme Realty', url: 'https://acme.example/', email: 'hello@acme.example', phone: '+92 42 3555 0100',
      city: 'Lahore', country: 'PK', industry: 'Real estate agent', description: 'Residential sales and rentals.',
    })
    expect(businesses[0]?.sameAs).toContain('https://www.facebook.com/acmerealty')
  })
  it('ignores invalid, oversized and wrongly typed script blocks', () => {
    expect(readJsonLd(parse('<script type="application/ld+json">{not json</script>'))).toEqual([])
    expect(readJsonLd(parse(`<script type="application/ld+json">{"@type":"Organization","name":"${'x'.repeat(250_000)}"}</script>`))).toEqual([])
    expect(readJsonLd(parse('<script type="text/plain">{"@type":"Organization","name":"A"}</script>'))).toEqual([])
  })
  it('limits nesting depth so deeply nested data is not walked', () => {
    let nested = '{"@type":"Organization","name":"Deep"}'
    for (let i = 0; i < 20; i += 1) nested = `{"@graph":[${nested}]}`
    expect(readJsonLd(parse(`<script type="application/ld+json">${nested}</script>`))).toEqual([])
  })
  it('does not execute the script', () => {
    readJsonLd(parse('<script type="application/ld+json">{"@type":"Organization","name":"A"}</script><script>window.__ran=1</script>'))
    expect((window as unknown as Record<string, unknown>).__ran).toBeUndefined()
  })
})

describe('readMeta and nameFromTitle', () => {
  it('reads title, site name, description and a valid language', () => {
    const meta = readMeta(loadFixture('rich-business.html'))
    expect(meta).toEqual({ title: 'Acme Realty | Homes in Lahore', siteName: 'Acme Realty Pvt Ltd', description: 'Family-run estate agents serving DHA Lahore since 1999.', language: 'en-GB' })
  })
  it('drops an invalid language attribute', () => {
    expect(readMeta(parse('<html lang="<script>"><title>t</title>')).language).toBeNull()
  })
  it('takes the first part of a title', () => {
    expect(nameFromTitle('Acme Realty | Homes in Lahore')).toBe('Acme Realty')
    expect(nameFromTitle('Plain Shop – Welcome')).toBe('Plain Shop')
    expect(nameFromTitle('Well-known Co')).toBe('Well-known Co')
  })
})
