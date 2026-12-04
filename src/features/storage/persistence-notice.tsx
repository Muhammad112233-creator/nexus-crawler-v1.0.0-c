import { Button } from '@/components/ui/button'
import { retrySaving } from '@/storage/persistence'
import { usePersistenceStore } from '@/store/persistence-store'

const when = (time: number): string => new Date(time).toLocaleTimeString()

/**
 * Says plainly where the data lives and whether saving works. Shown wherever leads, history or exports appear,
 * so nobody believes data is safe when it is only in memory.
 */
export function PersistenceNotice() {
  const { state, message, lastSavedAt, dirty, loaded } = usePersistenceStore()

  if (state === 'loading') {
    return (
      <div role="status" className="rounded-lg border bg-card/60 p-3 text-sm text-muted-foreground">
        Loading saved data from this browser…
      </div>
    )
  }

  if (state === 'ready') {
    return (
      <div role="note" className="rounded-lg border bg-card/60 p-3 text-sm text-muted-foreground">
        <p>
          Saved in this browser (IndexedDB). Nothing is sent anywhere.
          {dirty ? ' Saving changes…' : lastSavedAt !== null ? ` Last saved ${when(lastSavedAt)}.` : ''}
        </p>
        {loaded.unreadable > 0 ? (
          <p className="mt-1 text-warning">{loaded.unreadable} saved entr{loaded.unreadable === 1 ? 'y was' : 'ies were'} damaged or from an incompatible version and were skipped.</p>
        ) : null}
        {loaded.interrupted > 0 ? <p className="mt-1">{loaded.interrupted} crawl{loaded.interrupted === 1 ? '' : 's'} ended without finishing because the tab was closed. {loaded.interrupted === 1 ? 'It is' : 'They are'} marked as interrupted in Crawl History.</p> : null}
      </div>
    )
  }

  return (
    <div role="note" className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">
        {state === 'error' ? 'Your latest changes could not be saved.' : 'Nothing is being saved.'}
      </p>
      <p className="mt-1">
        {message ?? 'Saving has not started.'} Everything stays in memory and is lost when you close or reload this tab. Export your leads to keep them.
      </p>
      {state === 'error' ? (
        <Button className="mt-2" size="sm" variant="secondary" onClick={() => void retrySaving()}>
          Try saving again
        </Button>
      ) : null}
    </div>
  )
}
