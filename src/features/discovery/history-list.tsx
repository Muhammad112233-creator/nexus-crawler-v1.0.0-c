import { useState } from 'react'
import { History, RotateCcw, Trash2 } from 'lucide-react'
import { EmptyState } from '@/components/layout/empty-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmModal } from '@/components/ui/modal'
import { placeText } from '@/discovery/brief'
import { formatDateTime } from '@/lib/format'
import { useDiscoveryStore, type SavedBrief } from '@/store/discovery-store'

/** Saved search plans. A plan records what you intended to look for; it does not mean anything was searched. */
export function HistoryList({ onReuse }: { onReuse: (entry: SavedBrief) => void }) {
  const history = useDiscoveryStore((state) => state.history)
  const [confirmAll, setConfirmAll] = useState(false)

  if (history.length === 0) {
    return (
      <Card>
        <CardContent>
          <EmptyState icon={History} title="No saved search plans" description="Plans you save on the Plan tab are listed here. They stay in this browser only." />
        </CardContent>
      </Card>
    )
  }
  return (
    <div className="space-y-4">
      <ul className="divide-y rounded-lg border" aria-label="Saved search plans">
        {history.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium break-words">{entry.title}</p>
              <p className="text-xs text-muted-foreground">
                Saved {formatDateTime(entry.savedAt)} · {entry.brief.sources.length} source{entry.brief.sources.length === 1 ? '' : 's'}
                {placeText(entry.brief) ? ` · ${placeText(entry.brief)}` : ' · worldwide'}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="secondary" onClick={() => onReuse(entry)} aria-label={`Reuse the plan ${entry.title}`}>
                <RotateCcw aria-hidden="true" /> Reuse
              </Button>
              <Button size="icon" variant="ghost" onClick={() => useDiscoveryStore.getState().remove(entry.id)} aria-label={`Delete the plan ${entry.title}`}>
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Button variant="ghost" className="text-destructive" onClick={() => setConfirmAll(true)}>
        <Trash2 aria-hidden="true" /> Delete all {history.length} plans
      </Button>
      <ConfirmModal
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title={`Delete all ${history.length} saved plans?`}
        description="The plans are removed from this browser. Your leads and crawl history are not affected. This cannot be undone."
        confirmLabel="Delete all"
        onConfirm={() => useDiscoveryStore.getState().clearHistory()}
      />
    </div>
  )
}
