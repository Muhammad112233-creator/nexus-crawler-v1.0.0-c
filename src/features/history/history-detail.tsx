import { Modal } from '@/components/ui/modal'
import { Badge } from '@/components/ui/badge'
import type { HistoryEntry } from '@/history/types'
import { formatBytes, formatDuration, formatNumber } from '@/lib/format'
import { HistoryStatusBadge } from '@/features/history/status-badge'

const when = (time: number): string => new Date(time).toLocaleString()
const BASIS = { owner: 'I own or run the site', 'written-permission': 'Written permission', 'terms-reviewed': 'Terms reviewed' } as const

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="text-xs font-medium text-muted-foreground uppercase sm:pt-0.5">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  )
}

export function HistoryDetail({ entry, onClose }: { entry: HistoryEntry | null; onClose: () => void }) {
  return (
    <Modal
      open={entry !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={entry ? `Crawl of ${new URL(entry.seedUrls[0] ?? 'http://unknown').host}` : 'Crawl'}
      description="Settings, results and the saved log for this crawl. Page contents are not stored."
    >
      {entry ? (
        <div className="space-y-5">
          <dl className="space-y-3">
            <Row label="Status">
              <HistoryStatusBadge status={entry.status} />
              {entry.status === 'interrupted' ? <span className="ml-2 text-xs text-muted-foreground">The tab was closed before it finished.</span> : null}
            </Row>
            <Row label="Started">{when(entry.startedAt)}</Row>
            <Row label="Finished">{entry.finishedAt === null ? '–' : when(entry.finishedAt)}</Row>
            <Row label="Start addresses">{entry.seedUrls.map((url) => <p key={url} className="font-mono text-xs break-all">{url}</p>)}</Row>
            {entry.additionalOrigins.length > 0 ? <Row label="Extra origins">{entry.additionalOrigins.map((url) => <p key={url} className="font-mono text-xs break-all">{url}</p>)}</Row> : null}
            <Row label="Permission basis">{BASIS[entry.authorizationBasis]}</Row>
            <Row label="Extraction rules">{entry.rulesName || '–'}</Row>
          </dl>

          <section aria-label="Results" className="space-y-2">
            <h3 className="text-sm font-semibold">Results</h3>
            <p className="text-sm text-muted-foreground">
              {formatNumber(entry.stats.succeeded)} pages read of {formatNumber(entry.stats.processed)} requested, {formatNumber(entry.stats.failed)} failed, {formatNumber(entry.stats.skipped)} skipped,{' '}
              {formatBytes(entry.stats.bytes)} in {formatDuration(entry.stats.durationMs)}.
            </p>
            <p className="text-sm text-muted-foreground">
              Leads: {formatNumber(entry.leads.added)} new, {formatNumber(entry.leads.merged)} merged into existing leads, {formatNumber(entry.leads.skippedSuppressed)} skipped by the do-not-contact list.
            </p>
          </section>

          <section aria-label="Settings used" className="space-y-2">
            <h3 className="text-sm font-semibold">Settings used</h3>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="muted">Depth {entry.settings.maxDepth}</Badge>
              <Badge variant="muted">Up to {formatNumber(entry.settings.maxPages)} pages</Badge>
              <Badge variant="muted">{entry.settings.requestDelayMs} ms between requests</Badge>
              <Badge variant="muted">{entry.settings.timeoutMs / 1000} s timeout</Badge>
              <Badge variant="muted">{entry.settings.respectRobots ? 'robots.txt respected' : 'robots.txt not checked'}</Badge>
            </div>
          </section>

          <section aria-label="Log" className="space-y-2">
            <h3 className="text-sm font-semibold">Log ({entry.log.length})</h3>
            {entry.log.length === 0 ? (
              <p className="text-sm text-muted-foreground">No log lines were saved for this crawl.</p>
            ) : (
              <ol className="max-h-64 space-y-1 overflow-y-auto rounded-lg border p-2 font-mono text-xs">
                {entry.log.map((line, index) => (
                  <li key={`${line.at}-${index}`} className={line.level === 'error' ? 'text-destructive' : line.level === 'warning' ? 'text-warning' : 'text-muted-foreground'}>
                    <span className="text-muted-foreground">{new Date(line.at).toLocaleTimeString()}</span> {line.message}
                    {line.url ? <span className="break-all"> {line.url}</span> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      ) : null}
    </Modal>
  )
}
