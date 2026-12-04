import { useMemo, useRef, useState } from 'react'
import { Download, FileUp, ShieldAlert } from 'lucide-react'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { PersistenceNotice } from '@/features/storage/persistence-notice'
import { downloadFile } from '@/exports/download'
import { MAX_IMPORT_FILE_BYTES, parseImportText, type ParsedImport } from '@/exports/import'
import { buildBackupJson, buildLeadsCsv, buildLeadsJson, exportFilename, EXPORT_NOTICE, SCOPE_LABELS, selectForExport, type ExportScope } from '@/exports/leads-export'
import { formatNumber } from '@/lib/format'
import { useHistoryStore } from '@/store/history-store'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useLeadsStore } from '@/store/leads-store'
import { useRulesStore } from '@/store/rules-store'

type Format = 'csv' | 'json'

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.readAsText(file)
  })
}

export default function ExportCenterPage() {
  const leads = useLeadsStore((state) => state.leads)
  const suppressions = useLeadsStore((state) => state.suppressions)
  const history = useHistoryStore((state) => state.entries)
  const [scope, setScope] = useState<ExportScope>('not-rejected')
  const [format, setFormat] = useState<Format>('csv')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<{ name: string; data: ParsedImport } | null>(null)
  const [restoreSettings, setRestoreSettings] = useState(false)
  const [importMessage, setImportMessage] = useState<{ error: boolean; text: string }>({ error: false, text: '' })
  const fileInput = useRef<HTMLInputElement>(null)

  const chosen = useMemo(() => selectForExport(leads, scope), [leads, scope])
  const preview = useMemo(() => {
    const sample = chosen.slice(0, 3)
    return format === 'csv' ? buildLeadsCsv(sample).replace(/^﻿/, '') : buildLeadsJson(sample, 0)
  }, [chosen, format])

  function exportLeads() {
    const text = format === 'csv' ? buildLeadsCsv(chosen) : buildLeadsJson(chosen)
    const name = exportFilename('leads', format)
    downloadFile(name, format === 'csv' ? 'text/csv' : 'application/json', text)
    setMessage(`Downloaded ${formatNumber(chosen.length)} lead${chosen.length === 1 ? '' : 's'} as ${name}.`)
  }

  function exportBackup() {
    const text = buildBackupJson({
      leads,
      suppressions,
      history,
      keywords: useLeadSettingsStore.getState().keywords,
      ruleSet: useRulesStore.getState().ruleSet,
    })
    const name = exportFilename('backup', 'json')
    downloadFile(name, 'application/json', text)
    setMessage(`Downloaded the full backup as ${name}.`)
  }

  async function chooseFile(file: File | undefined) {
    setPending(null)
    setImportMessage({ error: false, text: '' })
    if (!file) return
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setImportMessage({ error: true, text: 'That file is too large to be a NEXUS CRAWLER export.' })
      return
    }
    try {
      const result = parseImportText(await readFile(file))
      if (!result.ok) setImportMessage({ error: true, text: result.error })
      else setPending({ name: file.name, data: result.data })
    } catch (error) {
      setImportMessage({ error: true, text: error instanceof Error ? error.message : 'The file could not be read.' })
    }
  }

  function applyImport() {
    if (!pending) return
    const { data } = pending
    const store = useLeadsStore.getState()
    // Do-not-contact entries go first, so imported leads that match them are skipped.
    const suppressed = store.importSuppressions(data.suppressions)
    const stats = store.importLeads(data.leads)
    const crawls = useHistoryStore.getState().addMany(data.history)
    let settings = ''
    if (restoreSettings) {
      if (data.keywords) useLeadSettingsStore.getState().setKeywords(data.keywords)
      if (data.ruleSet) useRulesStore.getState().setRuleSet(data.ruleSet)
      settings = ' Keywords and extraction rules were restored.'
    }
    setImportMessage({
      error: false,
      text:
        `Imported ${formatNumber(stats.added)} new lead(s) and merged ${formatNumber(stats.merged)} into existing ones.` +
        (stats.skippedSuppressed > 0 ? ` ${formatNumber(stats.skippedSuppressed)} were skipped by the do-not-contact list.` : '') +
        (suppressed > 0 ? ` ${formatNumber(suppressed)} do-not-contact entr${suppressed === 1 ? 'y' : 'ies'} added.` : '') +
        (crawls > 0 ? ` ${formatNumber(crawls)} history entr${crawls === 1 ? 'y' : 'ies'} added.` : '') +
        settings,
    })
    setPending(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  const skipped = pending ? pending.data.rejected.leads + pending.data.rejected.suppressions + pending.data.rejected.history : 0

  return (
    <PageContainer>
      <PageHeader title="Export Center" description="Download your leads as CSV or JSON, make a full backup, or restore one. Files are created in your browser and never uploaded." />
      <PersistenceNotice />
      <p role="note" className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm text-muted-foreground">
        <ShieldAlert className="mr-1.5 inline size-4 align-text-bottom text-warning" aria-hidden="true" />
        {EXPORT_NOTICE}
      </p>
      <p role="status" className="min-h-5 text-sm text-muted-foreground">{message}</p>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Export leads</CardTitle>
          <CardDescription>Choose which leads and which format.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="export-scope">Which leads</Label>
              <NativeSelect id="export-scope" value={scope} onChange={(event) => setScope(event.target.value as ExportScope)}>
                {(Object.keys(SCOPE_LABELS) as ExportScope[]).map((key) => (
                  <option key={key} value={key}>{SCOPE_LABELS[key]}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="export-format">Format</Label>
              <NativeSelect id="export-format" value={format} onChange={(event) => setFormat(event.target.value as Format)}>
                <option value="csv">CSV (opens in Excel, Google Sheets)</option>
                <option value="json">JSON (all details, can be imported again)</option>
              </NativeSelect>
            </div>
          </div>

          <p aria-live="polite" className="text-sm">
            <strong className="tabular-nums">{formatNumber(chosen.length)}</strong> of {formatNumber(leads.length)} lead{leads.length === 1 ? '' : 's'} will be exported.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={exportLeads} disabled={chosen.length === 0}>
              <Download aria-hidden="true" /> Download {format.toUpperCase()}
            </Button>
            {leads.length === 0 ? <span className="text-sm text-muted-foreground">There are no leads yet. Run a crawl first.</span> : null}
          </div>

          {format === 'csv' ? (
            <p className="text-xs text-muted-foreground">
              Spreadsheet protection is always on: any cell that starts with <code>=</code>, <code>+</code>, <code>-</code> or <code>@</code> gets a leading apostrophe so a spreadsheet cannot run it as a formula. Phone numbers that start with <code>+</code> therefore show an apostrophe; that is deliberate. The file is UTF-8 with a byte order mark, so Urdu and accented text open correctly.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">JSON keeps every value exactly as stored. If you open it in a spreadsheet, treat its text as untrusted.</p>
          )}

          {chosen.length > 0 ? (
            <details className="rounded-lg border p-3">
              <summary className="cursor-pointer text-sm font-medium">Preview the first {Math.min(3, chosen.length)} lead{chosen.length === 1 ? '' : 's'}</summary>
              <div className="relative mt-3 overflow-x-auto rounded-md bg-muted/40 p-3">
                <pre className="font-mono text-xs whitespace-pre" aria-label="Export preview">{preview}</pre>
              </div>
            </details>
          ) : null}
        </CardContent>
      </Card>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Backup and restore</CardTitle>
          <CardDescription>
            A backup holds your leads, do-not-contact list, crawl history, keywords and extraction rules. Use it to move to another browser or to recover after clearing site data.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button variant="secondary" onClick={exportBackup}>
            <Download aria-hidden="true" /> Download full backup (JSON)
          </Button>

          <div className="space-y-2 border-t pt-4">
            <Label htmlFor="import-file">Restore from a JSON export or backup</Label>
            <input
              id="import-file"
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="block w-full max-w-md text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium"
              onChange={(event) => void chooseFile(event.target.files?.[0])}
            />
            <p className="text-xs text-muted-foreground">
              Only files made by this app are accepted. Duplicates are merged with what you already have, nothing is overwritten, and every entry is checked first. CSV files cannot be imported.
            </p>
          </div>

          {pending ? (
            <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3" role="group" aria-label="Import summary">
              <p className="text-sm">
                <strong>{pending.name}</strong> contains {formatNumber(pending.data.leads.length)} lead(s)
                {pending.data.kind === 'backup' ? `, ${formatNumber(pending.data.suppressions.length)} do-not-contact entr${pending.data.suppressions.length === 1 ? 'y' : 'ies'} and ${formatNumber(pending.data.history.length)} history entr${pending.data.history.length === 1 ? 'y' : 'ies'}` : ''}.
                {skipped > 0 ? ` ${formatNumber(skipped)} unreadable entr${skipped === 1 ? 'y was' : 'ies were'} left out.` : ''}
              </p>
              {pending.data.suppressions.length > 0 ? (
                <p className="text-xs text-muted-foreground">Imported do-not-contact entries also remove any matching leads you already have.</p>
              ) : null}
              {pending.data.kind === 'backup' && (pending.data.keywords || pending.data.ruleSet) ? (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={restoreSettings} onChange={(event) => setRestoreSettings(event.target.checked)} />
                  Also replace my current keywords and extraction rules
                </label>
              ) : null}
              <div className="flex gap-2">
                <Button onClick={applyImport}>
                  <FileUp aria-hidden="true" /> Import
                </Button>
                <Button variant="secondary" onClick={() => { setPending(null); if (fileInput.current) fileInput.current.value = '' }}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
          <p role="status" className={importMessage.error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{importMessage.text}</p>
        </CardContent>
      </Card>
    </PageContainer>
  )
}
