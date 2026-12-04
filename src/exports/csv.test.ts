import { describe, expect, it } from 'vitest'
import { CSV_BOM, csvCell, toCsv } from '@/exports/csv'

/** Minimal RFC 4180 reader, to prove the output can be read back exactly. */
export function parseCsv(text: string): string[][] {
  const body = text.startsWith(CSV_BOM) ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i]!
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') {
        cell += '"'
        i += 1
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\r' && body[i + 1] === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      i += 1
    } else cell += ch
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

describe('csvCell', () => {
  it.each(['=1+1', '+923001234567', '-5', '@SUM(A1)', '\tcmd', '\rcmd', ' =1+1', '=HYPERLINK("http://evil.test","x")', '=cmd|\' /C calc\'!A0'])(
    'neutralises the formula-like cell %j',
    (value) => {
      const cell = csvCell(value)
      const unquoted = cell.startsWith('"') ? cell.slice(1, -1).replace(/""/g, '"') : cell
      expect(unquoted.startsWith("'")).toBe(true)
      expect(unquoted).toBe(`'${value}`)
    },
  )
  it('leaves ordinary text alone and quotes only when needed', () => {
    expect(csvCell('Acme Realty')).toBe('Acme Realty')
    expect(csvCell('a, b')).toBe('"a, b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
    expect(csvCell(' padded ')).toBe('" padded "')
    expect(csvCell('')).toBe('')
  })
  it('removes control characters but keeps Unicode text', () => {
    expect(csvCell('a\u0000b\u0007c')).toBe('abc')
    expect(csvCell('پراپرٹی ڈیلر — café')).toBe('پراپرٹی ڈیلر — café')
  })
  it('does not neutralise a minus sign inside text', () => {
    expect(csvCell('Smith-Jones')).toBe('Smith-Jones')
    expect(csvCell('a=b')).toBe('a=b')
  })
})

describe('toCsv', () => {
  it('starts with a byte order mark and uses CRLF line endings', () => {
    const csv = toCsv([['a', 'b'], ['1', '2']])
    expect(csv.startsWith(CSV_BOM)).toBe(true)
    expect(csv).toBe(`${CSV_BOM}a,b\r\n1,2\r\n`)
  })
  it('is read back exactly by a standard CSV parser, hostile cells included (apart from the deliberate apostrophe)', () => {
    const nasty = ['plain', 'with,comma', 'with "quotes"', 'multi\r\nline', '=cmd', 'ünïcödé', '', ' lead', 'trail ']
    const parsed = parseCsv(toCsv([nasty]))
    expect(parsed).toHaveLength(1)
    expect(parsed[0]).toEqual(['plain', 'with,comma', 'with "quotes"', 'multi\r\nline', "'=cmd", 'ünïcödé', '', ' lead', 'trail '])
  })
})
