import { describe, expect, it } from 'vitest'
import { DEFAULT_RULE_SET } from '@/extraction/ruleset'
import { buildBackupJson, buildLeadsJson } from '@/exports/leads-export'
import { parseImportText } from '@/exports/import'
import { recordToLead } from '@/leads/dedupe'
import { defaultOptions, makeRecord } from '@/leads/helpers.test-util'
import { EMPTY_KEYWORDS } from '@/leads/keywords'

const lead = recordToLead(makeRecord({ name: 'Acme Realty', website: 'https://acme.test', emails: ['info@acme.test'], phones: ['+924235550100'], city: 'Lahore' }), defaultOptions())

describe('parseImportText', () => {
  it('reads back a leads export exactly', () => {
    const result = parseImportText(buildLeadsJson([lead]))
    expect(result.ok && result.data).toMatchObject({ kind: 'leads', leads: [lead], rejected: { leads: 0 } })
  })
  it('reads back a full backup, including keywords and rules', () => {
    const keywords = { ...EMPTY_KEYWORDS, primary: ['realty'] }
    const text = buildBackupJson({ leads: [lead], suppressions: [{ id: 's1', kind: 'email', value: 'a@b.test', reason: 'x', addedAt: 5 }], history: [], keywords, ruleSet: { ...DEFAULT_RULE_SET, name: 'Mine' } })
    const result = parseImportText(`﻿${text}`)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.suppressions).toHaveLength(1)
      expect(result.data.keywords).toEqual(keywords)
      expect(result.data.ruleSet?.name).toBe('Mine')
    }
  })
  it.each([
    ['not json', 'not valid JSON'],
    ['[]', 'not a NEXUS CRAWLER export'],
    ['{"app":"Other","kind":"leads","schemaVersion":1}', 'not made by NEXUS CRAWLER'],
    ['{"app":"NEXUS CRAWLER","kind":"leads","schemaVersion":99}', 'newer version'],
    ['{"app":"NEXUS CRAWLER","kind":"mystery","schemaVersion":1}', 'not a leads export or a backup'],
  ])('refuses %s', (text, message) => {
    const result = parseImportText(text)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain(message)
  })
  it('refuses oversized text before parsing it', () => {
    expect(parseImportText('x'.repeat(26 * 1024 * 1024)).ok).toBe(false)
  })
  it('drops unreadable and hostile entries, counts them, and ignores extra data', () => {
    const text = JSON.stringify({
      app: 'NEXUS CRAWLER',
      kind: 'leads',
      schemaVersion: 1,
      leads: [lead, { id: 'bad' }, { ...lead, id: 'evil', website: 'javascript:alert(1)', emails: ['<script>@x.test'], __proto__: { polluted: true } }],
      evilField: '<script>alert(1)</script>',
    })
    const result = parseImportText(text)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.leads.map((l) => l.id)).toEqual([lead.id, 'evil'])
      expect(result.data.leads[1]).toMatchObject({ website: null, emails: [] })
      expect(result.data.rejected.leads).toBe(1)
      expect(JSON.stringify(result.data)).not.toContain('evilField')
    }
  })
  it('ignores suppressions, history and settings in a plain leads export', () => {
    const text = JSON.stringify({ app: 'NEXUS CRAWLER', kind: 'leads', schemaVersion: 1, leads: [lead], suppressions: [{ id: 's', kind: 'email', value: 'a@b.test' }], keywords: { primary: ['x'] } })
    const result = parseImportText(text)
    expect(result.ok && result.data).toMatchObject({ suppressions: [], keywords: null, ruleSet: null })
  })
})
