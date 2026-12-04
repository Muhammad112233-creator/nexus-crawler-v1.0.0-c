import { describe, expect, it } from 'vitest'
import { DEFAULT_RULE_SET } from '@/extraction/ruleset'
import { parseCsv } from '@/exports/csv.test'
import { buildBackupJson, buildLeadsCsv, buildLeadsJson, exportFilename, leadCsvHeader, selectForExport } from '@/exports/leads-export'
import { recordToLead } from '@/leads/dedupe'
import { defaultOptions, makeRecord } from '@/leads/helpers.test-util'
import { EMPTY_KEYWORDS } from '@/leads/keywords'

const lead = (input: Parameters<typeof makeRecord>[0], patch: Record<string, unknown> = {}) => ({ ...recordToLead(makeRecord(input), defaultOptions({ keywords: { ...EMPTY_KEYWORDS, primary: ['realty'] } })), ...patch })

const acme = lead({ name: 'Acme Realty', website: 'https://acme.test', emails: ['info@acme.test', 'sales@acme.test'], phones: ['+924235550100'], socials: [{ platform: 'x', url: 'https://x.com/acme' }], city: 'Lahore', country: 'PK', industry: 'Real estate', description: 'Homes, offices, plots', custom: { Fax: ['+924235550199'] }, at: 1_700_000_000_000 })
const evil = lead({ name: '=HYPERLINK("http://evil.test","click")', emails: ['x@evil.test'], phones: ['+92300111222'], description: '@SUM(1+1)', at: 1_700_000_100_000 }, { notes: '-2+3', consentNote: '+1' })

describe('buildLeadsCsv', () => {
  const csv = buildLeadsCsv([acme, evil])
  const rows = parseCsv(csv)

  it('has a header, one row per lead, and the same number of columns everywhere', () => {
    expect(rows).toHaveLength(3)
    expect(new Set(rows.map((row) => row.length)).size).toBe(1)
    expect(rows[0]?.slice(0, 5)).toEqual(['name', 'website', 'emails', 'phones', 'social_profiles'])
  })
  it('writes values in the documented columns', () => {
    const row = Object.fromEntries(rows[0]!.map((name, i) => [name, rows[1]![i]!]))
    expect(row).toMatchObject({
      name: 'Acme Realty',
      emails: 'info@acme.test; sales@acme.test',
      city: 'Lahore',
      first_seen: new Date(1_700_000_000_000).toISOString(),
      relevance: 'relevant',
      review: 'New',
      verification: 'Format-checked only',
      consent_evidence: '',
    })
    expect(row.source_urls).toMatch(/^http:\/\/localhost:4400\/page-\d+\.html$/)
    expect(Number(row.completeness)).toBeGreaterThan(0)
  })
  it('adds a column for each custom rule that produced values', () => {
    expect(rows[0]).toContain('custom_Fax')
    expect(leadCsvHeader([acme]).custom).toEqual(['Fax'])
    expect(leadCsvHeader([evil]).custom).toEqual([])
  })
  it('neutralises every formula-like value from crawled pages and from the person’s own notes', () => {
    const header = rows[0]!
    const cells = Object.fromEntries(header.map((name, i) => [name, rows[2]![i]!]))
    expect(cells.name).toBe(`'=HYPERLINK("http://evil.test","click")`)
    expect(cells.description).toBe("'@SUM(1+1)")
    expect(cells.phones).toBe("'+92300111222")
    expect(cells.notes).toBe("'-2+3")
    expect(cells.consent_evidence).toBe("'+1")
    // No cell anywhere starts with a formula character.
    for (const row of rows) for (const cell of row) expect(/^[=+\-@\t\r]/.test(cell)).toBe(false)
  })
  it('turns a hostile custom column name into a safe header', () => {
    const hostile = lead({ name: 'X', emails: ['x@x.test'], custom: { '=cmd': ['v'] } })
    const headerRow = parseCsv(buildLeadsCsv([hostile]))[0]!
    expect(headerRow).toContain('custom_=cmd')
    expect(headerRow.every((cell) => !/^[=+\-@]/.test(cell))).toBe(true)
  })
  it('exports an empty list as just the header', () => {
    expect(parseCsv(buildLeadsCsv([]))).toHaveLength(1)
  })
})

describe('selectForExport', () => {
  const rejected = { ...acme, id: 'r', review: 'rejected' as const }
  const approved = { ...evil, id: 'a', review: 'approved' as const }
  it('filters by scope', () => {
    const all = [acme, rejected, approved]
    expect(selectForExport(all, 'all')).toHaveLength(3)
    expect(selectForExport(all, 'not-rejected').map((l) => l.id)).toEqual([acme.id, 'a'])
    expect(selectForExport(all, 'approved').map((l) => l.id)).toEqual(['a'])
    expect(selectForExport(all, 'relevant').map((l) => l.id)).toEqual([acme.id, 'r'])
    expect(selectForExport(all, 'complete').every((l) => l.quality >= 70)).toBe(true)
  })
})

describe('JSON exports', () => {
  it('wraps leads in an envelope with the consent notice, and keeps values untouched', () => {
    const json = JSON.parse(buildLeadsJson([evil], 1_700_000_000_000)) as Record<string, unknown>
    expect(json).toMatchObject({ app: 'NEXUS CRAWLER', kind: 'leads', schemaVersion: 1, count: 1, exportedAt: new Date(1_700_000_000_000).toISOString() })
    expect(String(json.notice)).toMatch(/not consent/)
    expect((json.leads as Array<{ name: string }>)[0]?.name).toBe('=HYPERLINK("http://evil.test","click")')
  })
  it('builds a full backup with every kind of data', () => {
    const backup = JSON.parse(buildBackupJson({ leads: [acme], suppressions: [{ id: 's', kind: 'domain', value: 'x.test', reason: '', addedAt: 1 }], history: [], keywords: EMPTY_KEYWORDS, ruleSet: DEFAULT_RULE_SET })) as Record<string, unknown>
    expect(backup).toMatchObject({ kind: 'backup', counts: { leads: 1, suppressions: 1, history: 0 } })
    expect(backup.ruleSet).toMatchObject({ version: 1 })
    expect(JSON.stringify(backup.ruleSet)).not.toContain('"id"')
  })
  it('names files by kind and date', () => {
    expect(exportFilename('leads', 'csv', Date.UTC(2026, 11, 2, 10))).toBe('nexus-leads-2026-12-02.csv')
    expect(exportFilename('backup', 'json', Date.UTC(2026, 0, 5))).toBe('nexus-backup-2026-01-05.json')
  })
})
