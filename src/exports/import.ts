import { normalizeKeywordSet, type KeywordSet } from '@/leads/keywords'
import { parseRuleSet } from '@/extraction/ruleset'
import type { RuleSet } from '@/extraction/types'
import { EXPORT_APP, EXPORT_SCHEMA_VERSION } from '@/exports/leads-export'
import { MAX_HISTORY_ENTRIES, type HistoryEntry } from '@/history/types'
import { validateHistoryEntry } from '@/history/validate'
import { MAX_SUPPRESSIONS } from '@/leads/suppression'
import { MAX_LEADS, type Lead, type Suppression } from '@/leads/types'
import { validateAll, validateLead, validateSuppression } from '@/leads/validate'

export const MAX_IMPORT_FILE_BYTES = 25 * 1024 * 1024

export interface ParsedImport {
  kind: 'leads' | 'backup'
  leads: Lead[]
  suppressions: Suppression[]
  history: HistoryEntry[]
  keywords: KeywordSet | null
  ruleSet: RuleSet | null
  /** Entries in the file that could not be read and were left out. */
  rejected: { leads: number; suppressions: number; history: number }
  exportedAt: string | null
}

export type ImportResult = { ok: true; data: ParsedImport } | { ok: false; error: string }

/**
 * Reads a file made by this app's JSON export. The file is untrusted: it is parsed as data, every entry is
 * rebuilt by the same validators used for stored rows, and nothing in it is executed.
 */
export function parseImportText(text: string): ImportResult {
  if (text.length > MAX_IMPORT_FILE_BYTES) return { ok: false, error: 'That file is too large to be a NEXUS CRAWLER export.' }
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    return { ok: false, error: 'That file is not valid JSON. Only JSON exports can be imported, not CSV.' }
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { ok: false, error: 'That file is not a NEXUS CRAWLER export.' }
  const file = data as Record<string, unknown>
  if (file.app !== EXPORT_APP) return { ok: false, error: 'That file was not made by NEXUS CRAWLER.' }
  if (typeof file.schemaVersion !== 'number' || file.schemaVersion > EXPORT_SCHEMA_VERSION) {
    return { ok: false, error: 'That file was made by a newer version of NEXUS CRAWLER. Update the app, then try again.' }
  }
  if (file.kind !== 'leads' && file.kind !== 'backup') return { ok: false, error: 'That file is not a leads export or a backup.' }

  const leads = validateAll(file.leads, (item) => validateLead(item), MAX_LEADS)
  const suppressions = file.kind === 'backup' ? validateAll(file.suppressions, (item) => validateSuppression(item), MAX_SUPPRESSIONS) : { items: [], rejected: 0 }
  const history = file.kind === 'backup' ? validateAll(file.history, validateHistoryEntry, MAX_HISTORY_ENTRIES) : { items: [], rejected: 0 }
  let ruleSet: RuleSet | null = null
  if (file.kind === 'backup' && file.ruleSet !== undefined) {
    const parsed = parseRuleSet(file.ruleSet)
    ruleSet = parsed.ok ? parsed.ruleSet : null
  }

  return {
    ok: true,
    data: {
      kind: file.kind,
      leads: leads.items,
      suppressions: suppressions.items,
      history: history.items,
      keywords: file.kind === 'backup' && file.keywords !== undefined ? normalizeKeywordSet(file.keywords) : null,
      ruleSet,
      rejected: { leads: leads.rejected, suppressions: suppressions.rejected, history: history.rejected },
      exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt.slice(0, 40) : null,
    },
  }
}
