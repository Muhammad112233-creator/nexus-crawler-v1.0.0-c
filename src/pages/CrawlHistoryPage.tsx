import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { History, RotateCcw, Trash2 } from 'lucide-react'
import { EmptyState } from '@/components/layout/empty-state'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmModal } from '@/components/ui/modal'
import { HistoryDetail } from '@/features/history/history-detail'
import { HistoryStatusBadge } from '@/features/history/status-badge'
import { PersistenceNotice } from '@/features/storage/persistence-notice'
import { DEFAULT_FORM_VALUES } from '@/features/new-crawl/form'
import type { HistoryEntry } from '@/history/types'
import { formatDuration, formatNumber } from '@/lib/format'
import { useCrawlDraftStore } from '@/store/crawl-draft-store'
import { useHistoryStore } from '@/store/history-store'

function hostsOf(entry: HistoryEntry): string {
  const hosts = [...new Set(entry.seedUrls.map((url) => new URL(url).host))]
  return hosts.length > 2 ? `${hosts.slice(0, 2).join(', ')} +${hosts.length - 2}` : hosts.join(', ')
}

export default function CrawlHistoryPage() {
  const entries = useHistoryStore((state) => state.entries)
  const navigate = useNavigate()
  const [openId, setOpenId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | 'all' | null>(null)
  const [message, setMessage] = useState('')
  const open = entries.find((entry) => entry.id === openId) ?? null

  function reuse(entry: HistoryEntry) {
    const s = entry.settings
    // Everything except the permission confirmation: that has to be given again for every crawl.
    useCrawlDraftStore.getState().update({
      ...DEFAULT_FORM_VALUES,
      seedsText: entry.seedUrls.join('\n'),
      originsText: entry.additionalOrigins.join('\n'),
      maxDepth: String(s.maxDepth),
      maxPages: String(s.maxPages),
      requestDelayMs: String(s.requestDelayMs),
      timeoutSeconds: String(s.timeoutMs / 1000),
      maxResponseMiB: String(s.maxResponseBytes / (1024 * 1024)),
      concurrencyPerOrigin: String(s.concurrencyPerOrigin),
      maxRetries: String(s.maxRetries),
      respectRobots: s.respectRobots,
      basis: entry.authorizationBasis,
      authorized: false,
    })
    void navigate('/new-crawl')
  }

  return (
    <PageContainer>
      <PageHeader
        title="Crawl History"
        description="Every crawl you start is recorded here with its settings, results and log. Page contents are never stored."
        badges={<Badge variant="muted">{formatNumber(entries.length)} crawl{entries.length === 1 ? '' : 's'}</Badge>}
      />
      <PersistenceNotice />
      <p role="status" className="min-h-5 text-sm text-muted-foreground">{message}</p>

      {entries.length === 0 ? (
        <EmptyState icon={History} title="No crawls yet" description="Start a crawl of a site you are authorized to crawl and it will be listed here." />
      ) : (
        <Card variant="glass">
          <CardContent className="space-y-4 pt-5">
            <div className="relative overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[760px] text-left text-sm">
                <caption className="sr-only">Past crawls</caption>
                <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Started</th>
                    <th scope="col" className="px-3 py-2 font-medium">Site</th>
                    <th scope="col" className="px-3 py-2 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2 font-medium">Pages read</th>
                    <th scope="col" className="px-3 py-2 font-medium">Leads</th>
                    <th scope="col" className="px-3 py-2 font-medium">Time</th>
                    <th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {entries.map((entry) => (
                    <tr key={entry.id} className="align-top hover:bg-muted/40">
                      <td className="px-3 py-2 whitespace-nowrap">{new Date(entry.startedAt).toLocaleString()}</td>
                      <td className="max-w-[14rem] px-3 py-2 font-mono text-xs break-all">{hostsOf(entry)}</td>
                      <td className="px-3 py-2"><HistoryStatusBadge status={entry.status} /></td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(entry.stats.succeeded)} / {formatNumber(entry.stats.processed)}</td>
                      <td className="px-3 py-2 tabular-nums">+{formatNumber(entry.leads.added)}{entry.leads.merged > 0 ? <span className="text-xs text-muted-foreground"> ({formatNumber(entry.leads.merged)} merged)</span> : null}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{entry.status === 'running' ? '–' : formatDuration(entry.stats.durationMs)}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button size="sm" variant="secondary" onClick={() => setOpenId(entry.id)} aria-label={`Details of the crawl started ${new Date(entry.startedAt).toLocaleString()}`}>Details</Button>
                          <Button size="sm" variant="secondary" onClick={() => reuse(entry)} aria-label={`Reuse the settings of the crawl started ${new Date(entry.startedAt).toLocaleString()} again`}>
                            <RotateCcw aria-hidden="true" /> Reuse
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => setPendingDelete(entry.id)} aria-label={`Delete the crawl started ${new Date(entry.startedAt).toLocaleString()}`}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Reuse fills in the New Crawl form. You confirm permission again each time. Deleting history does not delete the leads those crawls found.
            </p>
            <Button variant="ghost" className="text-destructive" onClick={() => setPendingDelete('all')}>
              <Trash2 aria-hidden="true" /> Delete all {formatNumber(entries.length)} history entries
            </Button>
          </CardContent>
        </Card>
      )}

      <HistoryDetail entry={open} onClose={() => setOpenId(null)} />

      <ConfirmModal
        open={pendingDelete !== null}
        onOpenChange={(isOpen) => !isOpen && setPendingDelete(null)}
        title={pendingDelete === 'all' ? `Delete all ${entries.length} history entries?` : 'Delete this history entry?'}
        description="The record of the crawl is removed from this browser. Leads that the crawl found are kept. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => {
          if (pendingDelete === 'all') {
            useHistoryStore.getState().clear()
            setMessage('All history deleted.')
          } else if (pendingDelete !== null) {
            useHistoryStore.getState().remove(pendingDelete)
            setMessage('History entry deleted.')
          }
        }}
      />
    </PageContainer>
  )
}
