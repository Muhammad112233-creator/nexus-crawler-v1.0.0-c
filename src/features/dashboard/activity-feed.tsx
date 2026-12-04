import { Activity, CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import { EmptyState } from '@/components/layout/empty-state'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { useMetricsStore, type ActivityLevel } from '@/store/metrics-store'

const levelStyles: Record<ActivityLevel, { icon: LucideIcon; className: string; label: string }> = {
  info: { icon: Info, className: 'text-primary', label: 'Info' },
  success: { icon: CircleCheck, className: 'text-success', label: 'Success' },
  warning: { icon: TriangleAlert, className: 'text-warning', label: 'Warning' },
  error: { icon: CircleAlert, className: 'text-destructive', label: 'Error' },
}

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

export function ActivityFeed() {
  const activity = useMetricsStore((state) => state.activity)

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Live activity</CardTitle>
          <CardDescription>Newest events first.</CardDescription>
        </div>
        <Badge variant="muted">{activity.length} events</Badge>
      </CardHeader>
      <CardContent>
        {activity.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No activity yet"
            description="Requests, discoveries and errors appear here as soon as a crawl is running."
            className="py-8"
          />
        ) : null}
        {/* The log region stays mounted so screen readers announce additions politely. */}
        <div
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-label="Crawl activity"
          tabIndex={0}
          className={cn('max-h-80 overflow-y-auto rounded-lg', activity.length === 0 && 'hidden')}
        >
        <ol className="space-y-1">
          {activity.map((entry) => {
            const { icon: Icon, className, label } = levelStyles[entry.level]
            return (
              <li key={entry.id} className="flex items-start gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted/60">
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
                <time
                  dateTime={new Date(entry.timestamp).toISOString()}
                  className="shrink-0 font-mono text-xs text-muted-foreground"
                >
                  {clock.format(entry.timestamp)}
                </time>
              </li>
            )
          })}
        </ol>
        </div>
      </CardContent>
    </Card>
  )
}
