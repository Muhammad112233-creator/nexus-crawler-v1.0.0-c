import { extractFromDocument } from '@/extraction/extract'
import { loadFixture, parse, rulesWith } from '@/extraction/helpers.test-util'
import { createRule, DEFAULT_BUILTINS, DEFAULT_RULE_SET } from '@/extraction/ruleset'

const URL_ = 'https://acme.example/contact'
const NOW = 1_700_000_000_000
const run = (doc: Document, ruleSet = DEFAULT_RULE_SET, url = URL_) => extractFromDocument(doc, url, ruleSet, NOW)

describe('built-in extraction on a rich business page', () => {
  const { record } = run(loadFixture('rich-business.html'))

  it('produces a record with attribution', () => {
    expect(record).not.toBeNull()
    expect(record?.sourceUrl).toBe(URL_)
    expect(record?.extractedAt).toBe(NOW)
  })

  it('prefers structured data for name, website, location, industry and description', () => {
    const fields = record?.fields
    expect(fields?.name).toEqual({ value: 'Acme Realty', from: 'json-ld' })
    expect(fields?.website).toEqual({ value: 'https://acme.example/', from: 'json-ld' })
    expect(fields?.city?.value).toBe('Lahore')
    expect(fields?.country?.value).toBe('PK')
    expect(fields?.industry?.value).toBe('Real estate agent')
    expect(fields?.description).toEqual({ value: 'Residential sales and rentals.', from: 'json-ld' })
    expect(fields?.language).toBe('en-GB')
    expect(record?.missing).toEqual([])
  })

  it('collects emails from structured data, mailto links and page text, without duplicates', () => {
    expect(record?.fields.emails.map((e) => [e.value, e.from])).toEqual([
      ['hello@acme.example', 'json-ld'],
      ['sales@acme.example', 'mailto'],
      ['accounts@acme.example', 'text'],
    ])
  })

  it('never reads script, style or person data and rejects image names', () => {
    const all = record?.fields.emails.map((e) => e.value).join(' ') ?? ''
    expect(all).not.toMatch(/evil\.example|private\.person|2x\.png/)
  })

  it('collects phones and rejects dates, years and long ids', () => {
    const phones = record?.fields.phones.map((p) => p.value) ?? []
    expect(phones).toContain('+924235550100')
    expect(phones).toContain('+923001234567')
    expect(phones.join(' ')).not.toMatch(/1999|2004|123456789012345678/)
  })

  it('collects only real social profiles, once each', () => {
    const urls = record?.fields.socials.map((s) => s.value.url).sort()
    expect(urls).toEqual([
      'https://www.facebook.com/acmerealty',
      'https://www.instagram.com/acme.realty',
      'https://www.linkedin.com/company/acme-realty',
      'https://www.youtube.com/@acmerealty',
      'https://x.com/acmerealty',
    ])
  })

  it('is plain data: serialisable and free of DOM nodes', () => {
    const copy = JSON.parse(JSON.stringify(record)) as unknown
    expect(copy).toEqual(record)
  })
})

describe('the built-in switches', () => {
  const doc = () => loadFixture('rich-business.html')

  it('each switch removes its own source', () => {
    const noJson = run(doc(), rulesWith({ builtins: { ...DEFAULT_BUILTINS, jsonLd: false } })).record
    expect(noJson?.fields.name?.from).toBe('meta')
    expect(noJson?.fields.emails.some((e) => e.from === 'json-ld')).toBe(false)
    expect(noJson?.fields.city).toBeNull()

    const noEmails = run(doc(), rulesWith({ builtins: { ...DEFAULT_BUILTINS, emails: false } })).record
    expect(noEmails?.fields.emails.map((e) => e.from)).toEqual(['json-ld'])

    const noPhones = run(doc(), rulesWith({ builtins: { ...DEFAULT_BUILTINS, phones: false } })).record
    expect(noPhones?.fields.phones.map((p) => p.from)).toEqual(['json-ld'])

    const noSocial = run(doc(), rulesWith({ builtins: { ...DEFAULT_BUILTINS, social: false } })).record
    expect(noSocial?.fields.socials).toEqual([]) // the social switch also covers sameAs links in structured data

    const noMeta = run(doc(), rulesWith({ builtins: { ...DEFAULT_BUILTINS, jsonLd: false, meta: false } })).record
    expect(noMeta?.fields.name).toBeNull()
    expect(noMeta?.fields.description).toBeNull()
  })

  it('returns no record when everything is off and no rule matches', () => {
    const off = { emails: false, phones: false, social: false, jsonLd: false, meta: false }
    expect(run(doc(), rulesWith({ builtins: off })).record).toBeNull()
  })
})

describe('regression: adjacent numbers', () => {
  it('a phone followed by a street number stays one phone and does not duplicate the tel link', () => {
    const { record } = run(parse('<p class="phone"><a href="tel:+924235550100">+92 42 3555 0100</a></p><address>12 Main Boulevard</address>'))
    expect(record?.fields.phones.map((p) => p.value)).toEqual(['+924235550100'])
  })
})

describe('pages without leads', () => {
  it('yields no record for a page with no contact details', () => {
    const { record, diagnostics } = run(loadFixture('empty.html'))
    expect(record).toBeNull()
    expect(diagnostics).toEqual([])
  })

  it('does not count a title alone as a lead', () => {
    expect(run(parse('<title>Acme | Blog</title><p>An article</p>')).record).toBeNull()
  })

  it('ignores placeholder email domains from mailto and page text', () => {
    const { record } = run(parse('<a href="mailto:you@example.com">x</a> name@domain.com'))
    expect(record).toBeNull()
  })
})

describe('custom rules', () => {
  const messy = () => loadFixture('messy.html')

  it('reads text, several matches, and validates values by target', () => {
    const rules = [
      createRule({ id: 'n', label: 'Shops', target: 'custom', customName: 'Shop', selector: '.card .n', multiple: true }),
      createRule({ id: 'p', label: 'Phones', target: 'phone', selector: '.card .p', multiple: true }),
    ]
    const { record, diagnostics } = run(messy(), rulesWith({ rules }))
    expect(record?.custom).toEqual({ Shop: ['Plain Shop', 'Second Shop'] })
    expect(record?.fields.phones.find((p) => p.from === 'rule')).toMatchObject({ value: '03001112223', rule: 'Phones' })
    expect(diagnostics.find((d) => d.ruleId === 'p')).toMatchObject({ matched: 2, values: 1 })
  })

  it('takes only the first match unless "multiple" is set', () => {
    const rules = [createRule({ id: 'a', label: 'First', target: 'custom', customName: 'Shop', selector: '.n' })]
    expect(run(messy(), rulesWith({ rules })).record?.custom).toEqual({ Shop: ['Plain Shop'] })
  })

  it('a name rule wins over structured data and marks the record as a lead', () => {
    const rules = [createRule({ id: 'h', label: 'Heading', target: 'name', selector: 'h1' })]
    const { record } = run(loadFixture('rich-business.html'), rulesWith({ rules }))
    expect(record?.fields.name).toEqual({ value: 'Acme Realty', from: 'rule', rule: 'Heading' })
    const bare = run(parse('<h1>Solo Shop</h1>'), rulesWith({ rules })).record
    expect(bare?.fields.name?.value).toBe('Solo Shop')
  })

  it('reads attributes and resolves relative website links', () => {
    const rules = [createRule({ id: 'w', label: 'Site', target: 'website', selector: 'a.site', source: 'attribute', attribute: 'href' })]
    const { record } = run(parse('<a class="site" href="/shop?x=1#top">shop</a><a href="mailto:a@b.example">m</a>'), rulesWith({ rules }), 'https://acme.example/contact')
    expect(record?.fields.website).toEqual({ value: 'https://acme.example/shop?x=1', from: 'rule', rule: 'Site' })
  })

  it('rejects script and data URLs for website and social rules', () => {
    const rules = [
      createRule({ id: 'w', label: 'Site', target: 'website', selector: 'a.bad', source: 'attribute', attribute: 'href' }),
      createRule({ id: 's', label: 'Social', target: 'social', selector: 'a.bad', source: 'attribute', attribute: 'href', multiple: true }),
    ]
    const { record, diagnostics } = run(parse('<a class="bad" href="javascript:alert(1)">x</a><a class="bad" href="data:text/html,x">y</a><a href="mailto:a@b.example">m</a>'), rulesWith({ rules }))
    expect(record?.fields.website?.from).toBe('page-url')
    expect(record?.fields.socials).toEqual([])
    expect(diagnostics.every((d) => d.values === 0)).toBe(true)
  })

  it('strips control and bidi characters; formula-like text is kept as plain text for the export layer to neutralise', () => {
    const rules = [createRule({ id: 'r', label: 'RTL', customName: 'Rtl', selector: '.rtl' }), createRule({ id: 'f', label: 'Note', customName: 'Note', selector: '.note' })]
    const { record } = run(messy(), rulesWith({ rules }))
    expect(record?.custom.Rtl?.[0]).toBe('Evilgnp.exe')
    expect(record?.custom.Note?.[0]).toBe('=HYPERLINK("http://evil.example","click")')
  })

  it('reports an invalid selector and keeps running the other rules', () => {
    const rules = [
      createRule({ id: 'bad', label: 'Broken', selector: 'div[' }),
      createRule({ id: 'ok', label: 'Fine', customName: 'Heading', selector: 'h1' }),
    ]
    const { record, diagnostics } = run(parse('<h1>Hi</h1>'), rulesWith({ rules }))
    expect(diagnostics.find((d) => d.ruleId === 'bad')?.error).toMatch(/not a valid CSS selector/)
    expect(record?.custom).toEqual({ Heading: ['Hi'] })
  })

  it('reports an attribute rule without an attribute name', () => {
    const rules = [createRule({ id: 'a', label: 'NoAttr', selector: 'a', source: 'attribute', attribute: ' ' })]
    expect(run(parse('<a href="/x">x</a>'), rulesWith({ rules })).diagnostics[0]?.error).toMatch(/attribute/)
  })

  it('skips disabled rules entirely', () => {
    const rules = [createRule({ id: 'off', enabled: false, selector: 'h1', customName: 'H' })]
    const { record, diagnostics } = run(parse('<h1>Hi</h1><a href="mailto:a@b.example">m</a>'), rulesWith({ rules }))
    expect(diagnostics).toEqual([])
    expect(record?.custom).toEqual({})
  })

  it('does not read text from script or style elements', () => {
    const rules = [createRule({ id: 's', selector: 'script, style', multiple: true, customName: 'Code' })]
    expect(run(parse('<script>secret=1</script><style>a{}</style><a href="mailto:a@b.example">m</a>'), rulesWith({ rules })).record?.custom).toEqual({})
  })

  it('caps matched elements and values per rule', () => {
    const items = Array.from({ length: 500 }, (_, i) => `<li>item ${i}</li>`).join('')
    const rules = [createRule({ id: 'l', selector: 'li', multiple: true, customName: 'Items' })]
    const { record, diagnostics } = run(parse(`<ul>${items}</ul><a href="mailto:a@b.example">m</a>`), rulesWith({ rules }))
    expect(diagnostics[0]?.matched).toBe(200)
    expect(record?.custom.Items).toHaveLength(20)
  })

  it('applies the lower-case transform', () => {
    const rules = [createRule({ id: 't', selector: '.x', customName: 'X', transform: 'lowercase' })]
    expect(run(parse('<p class="x">LOUD Text</p>'), rulesWith({ rules })).record?.custom.X).toEqual(['loud text'])
  })
})

describe('records', () => {
  it('uses a stable id per source URL', () => {
    const doc = () => parse('<a href="mailto:a@b.example">m</a>')
    const a = run(doc(), DEFAULT_RULE_SET, 'https://acme.example/a').record
    const again = run(doc(), DEFAULT_RULE_SET, 'https://acme.example/a').record
    const other = run(doc(), DEFAULT_RULE_SET, 'https://acme.example/b').record
    expect(a?.id).toBe(again?.id)
    expect(a?.id).not.toBe(other?.id)
    expect(a?.id).toMatch(/^rec-[0-9a-f]{8}$/)
  })

  it('lists missing standard fields', () => {
    const { record } = run(parse('<a href="mailto:a@b.example">m</a>'))
    expect(record?.missing).toEqual(['name', 'phone', 'social', 'country', 'city', 'industry', 'description'])
    expect(record?.fields.website?.from).toBe('page-url')
  })
})

describe('hostile and large pages', () => {
  it('extracts from a 5,000-element page quickly', () => {
    const rows = Array.from({ length: 5000 }, (_, i) => `<div class="r"><a href="https://x.com/user${i}">u</a> row${i}@acme.example</div>`).join('')
    const start = performance.now()
    const { record } = run(parse(`<body>${rows}</body>`))
    expect(performance.now() - start).toBeLessThan(3000)
    expect(record?.fields.emails).toHaveLength(10)
    expect(record?.fields.socials).toHaveLength(12)
  })

  it('does not run scripts or event handlers in the parsed document', () => {
    run(parse('<img src=x onerror="window.__pwn=1"><script>window.__pwn=1</script><a href="mailto:a@b.example">m</a>'))
    expect((window as unknown as Record<string, unknown>).__pwn).toBeUndefined()
  })
})
