import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export type MetricTone = 'cyan' | 'purple' | 'success' | 'warning' | 'danger'

const toneClasses: Record<MetricTone, string> = {
  cyan: 'border-primary/30 bg-primary/10 text-primary',
  purple: 'border-accent/40 bg-accent/10 text-accent-soft',
  success: 'border-success/30 bg-success/10 text-success',
  warning: 'border-warning/30 bg-warning/10 text-warning',
  danger: 'border-destructive/30 bg-destructive/10 text-destructive',
}

interface MetricCardProps {
  /** Stable id used to link the label to the group for assistive technology. */
  id: string
  label: string
  icon: LucideIcon
  value: ReactNode
  hint?: string
  tone?: MetricTone
}

export function MetricCard({ id, label, icon: Icon, value, hint, tone = 'cyan' }: MetricCardProps) {
  const labelId = `metric-${id}-label`
  return (
    <Card role="group" aria-labelledby={labelId} className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <p id={labelId} className="text-sm font-medium text-muted-foreground">
          {label}
        </p>
        <span className={cn('flex size-9 items-center justify-center rounded-lg border', toneClasses[tone])}>
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </Card>
  )
}
