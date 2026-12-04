import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { isCrawlActive } from '@/crawler/session'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmModal } from '@/components/ui/modal'
import { PersistenceNotice } from '@/features/storage/persistence-notice'
import { formatBytes, formatNumber } from '@/lib/format'
import { deleteAllLocalData, deleteStoredData, getStorageInfo, requestPersistentStorage, type StorageInfo } from '@/storage/persistence'
import { useHistoryStore } from '@/store/history-store'
import { useLeadsStore } from '@/store/leads-store'
import { usePersistenceStore } from '@/store/persistence-store'

type Pending = 'leads' | 'history' | 'all' | null

const TEXT: Record<Exclude<Pending, null>, { title: string; description: string; label: string }> = {
  leads: {
    title: 'Delete all leads and the do-not-contact list?',
    description: 'Every lead and every do-not-contact entry is removed from this browser. A later crawl can collect the same people again. This cannot be undone. Export first if you may need them.',
    label: 'Delete leads',
  },
  history: {
    title: 'Delete all crawl history?',
    description: 'The records of past crawls are removed. Your leads are kept. This cannot be undone.',
    label: 'Delete history',
  },
  all: {
    title: 'Delete everything this app stores?',
    description: 'Leads, do-not-contact list, crawl history, extraction rules, keywords, saved search plans, the saved New Crawl form and interface settings are all removed from this browser. This cannot be undone.',
    label: 'Delete everything',
  },
}

export function DataControls() {
  const leadCount = useLeadsStore((state) => state.leads.length)
  const suppressionCount = useLeadsStore((state) => state.suppressions.length)
  const historyCount = useHistoryStore((state) => state.entries.length)
  const storageState = usePersistenceStore((state) => state.state)
  const lastSavedAt = usePersistenceStore((state) => state.lastSavedAt)
  const [info, setInfo] = useState<StorageInfo | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    void getStorageInfo().then((next) => {
      if (!cancelled) setInfo(next)
    })
    return () => {
      cancelled = true
    }
  }, [storageState, lastSavedAt])

  async function keepData() {
    const granted = await requestPersistentStorage()
    setInfo(await getStorageInfo())
    setMessage(granted ? 'The browser agreed to keep this site’s data unless you clear it yourself.' : 'The browser did not agree. Your data is still saved, but the browser may remove it if the device runs low on space. Make a backup in the Export Center.')
  }

  async function confirmDelete(kind: Exclude<Pending, null>) {
    if (isCrawlActive()) {
      setMessage('A crawl is running. Stop it before deleting data.')
      return
    }
    if (kind === 'all') await deleteAllLocalData()
    else await deleteStoredData(kind)
    setMessage(kind === 'all' ? 'Everything was deleted.' : kind === 'leads' ? 'Leads and the do-not-contact list were deleted.' : 'Crawl history was deleted.')
  }

  const percent = info?.usageBytes != null && info.quotaBytes ? Math.max(0.01, (info.usageBytes / info.quotaBytes) * 100) : null

  return (
    <Card variant="glass">
      <CardHeader>
        <CardTitle>Your data</CardTitle>
        <CardDescription>Everything is stored in this browser only. Deleting it here deletes it from IndexedDB too.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <PersistenceNotice />
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            ['Leads', leadCount],
            ['Do-not-contact entries', suppressionCount],
            ['Crawls in history', historyCount],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <dt className="text-xs font-medium text-muted-foreground uppercase">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{formatNumber(Number(value))}</dd>
            </div>
          ))}
        </dl>

        <div className="space-y-1 text-sm" aria-live="polite">
          {info?.usageBytes != null ? (
            <p>
              Browser storage used by this site: <strong>{formatBytes(info.usageBytes)}</strong>
              {info.quotaBytes ? ` of about ${formatBytes(info.quotaBytes)} available${percent !== null ? ` (${percent < 1 ? 'under 1' : percent.toFixed(0)}%)` : ''}` : ''}. This includes everything the site stores, not only leads.
            </p>
          ) : (
            <p className="text-muted-foreground">This browser does not report how much storage is used.</p>
          )}
          {info?.persisted === true ? <p className="text-muted-foreground">The browser has agreed to keep this site’s data.</p> : null}
        </div>

        <div className="flex flex-wrap gap-2">
          {info?.persisted === false ? (
            <Button variant="secondary" onClick={() => void keepData()}>Ask the browser to keep my data</Button>
          ) : null}
          <Button variant="secondary" className="text-destructive" onClick={() => setPending('history')} disabled={historyCount === 0}>
            <Trash2 aria-hidden="true" /> Delete crawl history
          </Button>
          <Button variant="secondary" className="text-destructive" onClick={() => setPending('leads')} disabled={leadCount + suppressionCount === 0}>
            <Trash2 aria-hidden="true" /> Delete leads and do-not-contact list
          </Button>
          <Button variant="destructive" onClick={() => setPending('all')}>
            <Trash2 aria-hidden="true" /> Delete everything
          </Button>
        </div>
        <p role="status" className="min-h-5 text-sm text-muted-foreground">{message}</p>
      </CardContent>

      {pending ? (
        <ConfirmModal
          open
          onOpenChange={(open) => !open && setPending(null)}
          title={TEXT[pending].title}
          description={TEXT[pending].description}
          confirmLabel={TEXT[pending].label}
          onConfirm={() => void confirmDelete(pending)}
        />
      ) : null}
    </Card>
  )
}
