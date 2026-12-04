import { neutralizeFormula } from '@/extraction/normalize'

/**
 * CSV writing for spreadsheets.
 *
 * Every cell goes through the same path:
 * 1. control characters are removed,
 * 2. neutralizeFormula() puts an apostrophe in front of anything a spreadsheet could read as a formula
 *    (= + - @, tab, carriage return, also after leading spaces),
 * 3. the cell is quoted when it contains a comma, quote or line break (RFC 4180, quotes doubled).
 * Crawled text is untrusted, so this applies to headers and to every value, with no exceptions.
 */

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g

export function csvCell(value: string): string {
  const safe = neutralizeFormula(value.replace(CONTROL, ''))
  return /[",\r\n]/.test(safe) || /^\s|\s$/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export const CSV_BOM = '﻿'

/** Rows of cells to CSV text. CRLF line endings, and a UTF-8 byte order mark so Excel reads Urdu and accents correctly. */
export function toCsv(rows: ReadonlyArray<readonly string[]>): string {
  return CSV_BOM + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
