import { Badge } from '@/components/ui/badge'
import type { HistoryStatus } from '@/history/types'

const STATUS: Record<HistoryStatus, { label: string; variant: 'accent' | 'success' | 'warning' | 'destructive' | 'muted' }> = {
  running: { label: 'Running', variant: 'accent' },
  completed: { label: 'Completed', variant: 'success' },
  stopped: { label: 'Stopped', variant: 'warning' },
  failed: { label: 'Failed', variant: 'destructive' },
  interrupted: { label: 'Interrupted', variant: 'muted' },
}

export function HistoryStatusBadge({ status }: { status: HistoryStatus }) {
  return <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>
}
