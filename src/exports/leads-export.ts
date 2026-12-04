import { serializeRuleSet } from '@/extraction/ruleset'
import type { RuleSet } from '@/extraction/types'
import type { HistoryEntry } from '@/history/types'
import { COMPLETE_QUALITY } from '@/leads/filter'
import type { KeywordSet } from '@/leads/keywords'
import { VERIFICATION_LABELS, REVIEW_LABELS, type Lead, type Suppression } from '@/leads/types'
import { toCsv } from '@/exports/csv'

export const EXPORT_APP = 'NEXUS CRAWLER'
export const EXPORT_SCHEMA_VERSION = 1
export const EXPORT_NOTICE =
  'Contact details found on public pages are not consent to send marketing. Check the rules that apply to you before contacting anyone.'

export type ExportScope = 'all' | 'not-rejected' | 'approved' | 'relevant' | 'complete'

export const SCOPE_LABELS: Record<ExportScope, string> = {
  all: 'All leads',
  'not-rejected': 'All except rejected',
  approved: 'Approved only',
  relevant: 'Relevant to my keywords',
  complete: `Complete (${COMPLETE_QUALITY} or more)`,
}

export function selectForExport(leads: readonly Lead[], scope: ExportScope): Lead[] {
  switch (scope) {
    case 'all':
      return [...leads]
    case 'not-rejected':
      return leads.filter((lead) => lead.review !== 'rejected')
    case 'approved':
      return leads.filter((lead) => lead.review === 'approved')
    case 'relevant':
      return leads.filter((lead) => lead.relevance.label === 'relevant')
    case 'complete':
      return leads.filter((lead) => lead.quality >= COMPLETE_QUALITY)
  }
}

const COLUMNS = [
  'name',
  'website',
  'emails',
  'phones',
  'social_profiles',
  'country',
  'city',
  'industry',
  'description',
  'source_urls',
  'first_seen',
  'last_seen',
  'matched_keywords',
  'relevance_score',
  'relevance',
  'completeness',
  'missing_fields',
  'verification',
  'review',
  'consent_evidence',
  'notes',
] as const

const MAX_CUSTOM_COLUMNS = 20
const iso = (time: number): string => new Date(time).toISOString()
const join = (values: readonly string[]): string => values.join('; ')

/** Column names used for the leads CSV, then one `custom_<name>` column per custom rule that produced values. */
export function leadCsvHeader(leads: readonly Lead[]): { header: string[]; custom: string[] } {
  const custom: string[] = []
  for (const lead of leads) {
    for (const name of Object.keys(lead.custom)) {
      if (!custom.includes(name) && custom.length < MAX_CUSTOM_COLUMNS) custom.push(name)
    }
  }
  return { header: [...COLUMNS, ...custom.map((name) => `custom_${name}`)], custom }
}

export function buildLeadsCsv(leads: readonly Lead[]): string {
  const { header, custom } = leadCsvHeader(leads)
  const rows = leads.map((lead) => [
    lead.name ?? '',
    lead.website ?? '',
    join(lead.emails),
    join(lead.phones),
    join(lead.socials.map((social) => social.url)),
    lead.country ?? '',
    lead.city ?? '',
    lead.industry ?? '',
    lead.description ?? '',
    join(lead.sources.map((source) => source.url)),
    iso(lead.firstSeenAt),
    iso(lead.lastSeenAt),
    join(lead.relevance.matched),
    lead.relevance.score === null ? '' : String(lead.relevance.score),
    lead.relevance.label,
    String(lead.quality),
    join(lead.missing),
    VERIFICATION_LABELS[lead.verification],
    REVIEW_LABELS[lead.review],
    lead.consentNote,
    lead.notes,
    ...custom.map((name) => join(lead.custom[name] ?? [])),
  ])
  return toCsv([header, ...rows])
}

function envelope(kind: 'leads' | 'backup', now: number) {
  return { app: EXPORT_APP, kind, schemaVersion: EXPORT_SCHEMA_VERSION, exportedAt: iso(now), notice: EXPORT_NOTICE }
}

/** Leads as JSON. Values are exactly as stored (JSON is data, not a spreadsheet, so nothing is prefixed). */
export function buildLeadsJson(leads: readonly Lead[], now: number = Date.now()): string {
  return JSON.stringify({ ...envelope('leads', now), count: leads.length, leads }, null, 2)
}

export interface BackupInput {
  leads: readonly Lead[]
  suppressions: readonly Suppression[]
  history: readonly HistoryEntry[]
  keywords: KeywordSet
  ruleSet: RuleSet
}

/** Everything this app stores, for restoring on another browser or after clearing site data. */
export function buildBackupJson(input: BackupInput, now: number = Date.now()): string {
  return JSON.stringify(
    {
      ...envelope('backup', now),
      counts: { leads: input.leads.length, suppressions: input.suppressions.length, history: input.history.length },
      leads: input.leads,
      suppressions: input.suppressions,
      history: input.history,
      keywords: input.keywords,
      ruleSet: JSON.parse(serializeRuleSet(input.ruleSet)) as unknown,
    },
    null,
    2,
  )
}

export function exportFilename(kind: 'leads' | 'backup' | 'summary', extension: 'csv' | 'json', now: number = Date.now()): string {
  return `nexus-${kind}-${new Date(now).toISOString().slice(0, 10)}.${extension}`
}
