import { toCsv } from '@/exports/csv'
import type { KeywordStats } from '@/analytics/keyword-stats'
import type { LeadSummary } from '@/analytics/summary'
import { RELEVANCE_LABELS, REVIEW_LABELS, VERIFICATION_LABELS } from '@/leads/types'

/** The tables on the Results tab as one CSV: section, name, number. Cells are formula-protected like every export. */
export function buildSummaryCsv(summary: LeadSummary, keywords: KeywordStats): string {
  const rows: string[][] = [['section', 'name', 'leads']]
  const add = (section: string, name: string, count: number) => rows.push([section, name, String(count)])
  add('total', 'All leads', summary.total)
  for (const row of summary.byCountry) add('country', row.label, row.count)
  for (const row of summary.byCity) add('city', row.label, row.count)
  for (const row of summary.byIndustry) add('industry', row.label, row.count)
  for (const row of summary.bySourceKind) add('source kind', row.label, row.count)
  for (const row of summary.bySourceHost) add('source site', row.label, row.count)
  for (const row of summary.socialPresence) add('social profile listed', row.label, row.count)
  for (const [key, count] of Object.entries(summary.relevance)) add('relevance', RELEVANCE_LABELS[key as keyof typeof RELEVANCE_LABELS], count)
  for (const [key, count] of Object.entries(summary.verification)) add('verification', VERIFICATION_LABELS[key as keyof typeof VERIFICATION_LABELS], count)
  for (const [key, count] of Object.entries(summary.review)) add('review', REVIEW_LABELS[key as keyof typeof REVIEW_LABELS], count)
  for (const stat of keywords.stats) add(`keyword (${stat.kind})`, stat.keyword, stat.leads)
  if (!keywords.empty) add('keyword', 'No keyword matched', keywords.noMatch)
  return toCsv(rows)
}
