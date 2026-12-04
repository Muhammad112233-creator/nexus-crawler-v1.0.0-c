import { Badge, type BadgeProps } from '@/components/ui/badge'
import type { CrawlStatus } from '@/store/metrics-store'

const statusDisplay: Record<CrawlStatus, { label: string; variant: NonNullable<BadgeProps['variant']> }> = {
  idle: { label: 'Idle', variant: 'muted' },
  running: { label: 'Running', variant: 'default' },
  paused: { label: 'Paused', variant: 'warning' },
  stopped: { label: 'Stopped', variant: 'muted' },
  completed: { label: 'Completed', variant: 'success' },
  failed: { label: 'Failed', variant: 'destructive' },
}

export function CrawlStatusBadge({ status }: { status: CrawlStatus }) {
  const { label, variant } = statusDisplay[status]
  return (
    <Badge variant={variant}>
      <span className="sr-only">Crawl status: </span>
      {label}
    </Badge>
  )
}
