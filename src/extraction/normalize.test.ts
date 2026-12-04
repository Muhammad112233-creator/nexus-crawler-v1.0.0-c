import { cleanText, isPlaceholderEmail, neutralizeFormula, normalizeEmail, normalizePhone, normalizeWebUrl, websiteOrigin } from '@/extraction/normalize'

describe('cleanText', () => {
  it('folds whitespace, strips control and bidi-override characters and caps length', () => {
    expect(cleanText('  a \n\t b  ')).toBe('a b')
    expect(cleanText('Evil‮gnp.exe\u0007')).toBe('Evilgnp.exe')
    expect(cleanText('x'.repeat(900), 100)).toHaveLength(100)
  })
})

describe('normalizeEmail', () => {
  it('lower-cases and accepts ordinary addresses', () => {
    expect(normalizeEmail('Sales@Acme.Example')).toBe('sales@acme.example')
    expect(normalizeEmail('mailto:a.b+tag@sub.example.co.uk?subject=Hi')).toBe('a.b+tag@sub.example.co.uk')
  })
  it.each(['', 'plain', '@x.com', 'a@', 'a@b', 'a@@b.com', 'a b@c.com', '.a@b.com', 'a..b@c.com', 'a@-b.com', 'logo@2x.png', 'a@b.c', 'x@y.123'])('rejects %j', (value) => {
    expect(normalizeEmail(value)).toBeNull()
  })
  it('flags placeholder domains', () => {
    expect(isPlaceholderEmail('x@example.com')).toBe(true)
    expect(isPlaceholderEmail('x@acme.example')).toBe(false)
  })
})

describe('normalizePhone', () => {
  it('keeps digits and a leading plus', () => {
    expect(normalizePhone('+92 (300) 123-4567')).toBe('+923001234567')
    expect(normalizePhone('tel:042-3555-0100')).toBe('0423555010' + '0')
    expect(normalizePhone('0092 300 1234567')).toBe('+923001234567')
  })
  it.each(['', 'call me', '123', '1'.repeat(20), '2024-11-26', '1999-2004', '0000000000', '12345abc67', '+', '(a)'])('rejects %j', (value) => {
    expect(normalizePhone(value)).toBeNull()
  })
})

describe('normalizeWebUrl', () => {
  it('accepts http(s), resolves relative values and drops fragments', () => {
    expect(normalizeWebUrl('https://acme.example/a#x')).toBe('https://acme.example/a')
    expect(normalizeWebUrl('/about', 'https://acme.example/x/')).toBe('https://acme.example/about')
  })
  it.each(['javascript:alert(1)', 'data:text/html,hi', 'ftp://x.example', 'mailto:a@b.co', 'https://u:p@x.example/', '', 'not a url'])('rejects %j', (value) => {
    expect(normalizeWebUrl(value)).toBeNull()
  })
  it('returns the origin of a website', () => {
    expect(websiteOrigin('https://acme.example/deep/path?q=1')).toBe('https://acme.example')
    expect(websiteOrigin('nope')).toBeNull()
  })
})

describe('neutralizeFormula', () => {
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx', ' =1+1', '  @SUM(A1)', '\u00a0+1'])('prefixes %j', (cell) => {
    expect(neutralizeFormula(cell)).toBe(`'${cell}`)
  })
  it('leaves normal text alone', () => {
    expect(neutralizeFormula('Acme Realty')).toBe('Acme Realty')
    expect(neutralizeFormula('')).toBe('')
  })
})
