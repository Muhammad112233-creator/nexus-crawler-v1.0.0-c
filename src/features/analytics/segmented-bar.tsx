import { formatNumber } from '@/lib/format'

export type Tone = 'success' | 'primary' | 'warning' | 'muted' | 'danger' | 'accent'

const FILL: Record<Tone, string> = {
  success: 'bg-success',
  primary: 'bg-primary',
  warning: 'bg-warning',
  muted: 'bg-muted-foreground/50',
  danger: 'bg-destructive',
  accent: 'bg-accent',
}

export interface Part {
  label: string
  count: number
  tone: Tone
}

/**
 * One whole split into a few parts. A thin bar with a 2 px gap between parts, and below it a list that names
 * every part with its count and share, so the meaning never rests on colour alone.
 */
export function SegmentedBar({ parts, caption }: { parts: readonly Part[]; caption: string }) {
  const total = parts.reduce((sum, part) => sum + part.count, 0)
  if (total === 0) return <p className="text-sm text-muted-foreground">No leads yet.</p>
  return (
    <div className="space-y-3">
      <div role="img" aria-label={caption} className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full">
        {parts
          .filter((part) => part.count > 0)
          .map((part) => (
            <span key={part.label} className={`${FILL[part.tone]} first:rounded-l-full last:rounded-r-full`} style={{ width: `${(part.count / total) * 100}%` }} title={`${part.label}: ${formatNumber(part.count)}`} />
          ))}
      </div>
      <ul className="grid gap-y-1.5 text-sm">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2">
            <span className={`size-2.5 shrink-0 rounded-sm ${FILL[part.tone]}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{part.label}</span>
            <span className="font-mono tabular-nums">{formatNumber(part.count)}</span>
            <span className="w-10 text-right font-mono text-xs text-muted-foreground tabular-nums">{Math.round((part.count / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
