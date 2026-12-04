import { motion, useReducedMotion } from 'framer-motion'
import { formatNumber } from '@/lib/format'
import type { Bucket } from '@/analytics/summary'

interface RankedBarsProps {
  rows: readonly Bucket[]
  /** Names what a row counts, for the description read by screen readers. */
  noun?: string
  emptyText?: string
}

/**
 * Ranked horizontal bars: one hue, largest first, the number printed on each row so nothing depends on colour or
 * on reading a bar's length. Bars grow in once; with "reduce motion" on they simply appear.
 */
export function RankedBars({ rows, noun = 'leads', emptyText = 'Nothing to show yet.' }: RankedBarsProps) {
  const reduce = useReducedMotion()
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>
  const max = Math.max(...rows.map((row) => row.count), 1)
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  return (
    <ul className="space-y-2">
      {rows.map((row, index) => (
        <li key={row.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm" title={`${row.label}: ${formatNumber(row.count)} ${noun} (${Math.round((row.count / total) * 100)}%)`}>
          <span className="truncate" lang={undefined}>{row.label}</span>
          <span className="h-2 rounded-r-full bg-muted/60" aria-hidden="true">
            <motion.span
              className="block h-full rounded-r-full bg-primary"
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${Math.max(2, (row.count / max) * 100)}%` }}
              transition={{ duration: reduce ? 0 : 0.5, delay: reduce ? 0 : index * 0.03, ease: 'easeOut' }}
            />
          </span>
          <span className="w-10 text-right font-mono tabular-nums">{formatNumber(row.count)}</span>
        </li>
      ))}
    </ul>
  )
}
