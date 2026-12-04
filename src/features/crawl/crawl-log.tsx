import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { CrawlLogEntry, LogLevel } from '@/crawler/types'
import { cn } from '@/lib/utils'

const LEVELS: Record<LogLevel, { icon: LucideIcon; className: string; label: string }> = {
  info: { icon: Info, className: 'text-primary', label: 'Info' },
  success: { icon: CircleCheck, className: 'text-success', label: 'Success' },
  warning: { icon: TriangleAlert, className: 'text-warning', label: 'Warning' },
  error: { icon: CircleAlert, className: 'text-destructive', label: 'Error' },
}

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const VISIBLE_ENTRIES = 200

export function CrawlLog({ logs }: { logs: CrawlLogEntry[] }) {
  if (logs.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Nothing logged yet.</p>
  return (
    // aria-live is off on purpose: a crawl can log many lines per second. The status line above announces changes.
    <div role="log" aria-live="off" aria-label="Crawl log" tabIndex={0} className="max-h-96 overflow-y-auto rounded-lg">
    <ol className="space-y-1">
      {logs.slice(0, VISIBLE_ENTRIES).map((entry) => {
        const { icon: Icon, className, label } = LEVELS[entry.level]
        return (
          <li key={entry.id} className="flex items-start gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/60">
            <Icon className={cn('mt-0.5 size-4 shrink-0', className)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p>
                <span className="sr-only">{label}: </span>
                {entry.message}
              </p>
              {entry.url ? (
                <p className="truncate font-mono text-xs text-muted-foreground" title={entry.url}>
                  {entry.url}
                </p>
              ) : null}
            </div>
            <time dateTime={new Date(entry.timestamp).toISOString()} className="shrink-0 font-mono text-xs text-muted-foreground">
              {clock.format(entry.timestamp)}
            </time>
          </li>
        )
      })}
    </ol>
    </div>
  )
}
