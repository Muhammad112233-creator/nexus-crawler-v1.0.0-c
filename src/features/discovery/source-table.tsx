import { Badge } from '@/components/ui/badge'
import { ACCESS_LABELS, SOURCES, type SourceAccess } from '@/discovery/sources'

const VARIANT: Record<SourceAccess, 'success' | 'accent' | 'warning'> = { crawlable: 'success', 'import-only': 'accent', 'link-only': 'warning' }

/** What the app can honestly do with each source. Nothing here says a source was searched. */
export function SourceTable() {
  return (
    <ul className="divide-y rounded-lg border" aria-label="Source availability">
      {SOURCES.map((source) => (
        <li key={source.id} className="grid gap-1 p-3 sm:grid-cols-[14rem_1fr] sm:gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">{source.label}</p>
            <Badge variant={VARIANT[source.access]}>{ACCESS_LABELS[source.access]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{source.reason}</p>
        </li>
      ))}
    </ul>
  )
}
