import { Badge } from '@/components/ui/badge'
import type { PageResult } from '@/crawler/types'
import { describeOutcome, describeResult } from '@/features/crawl/outcome'
import { formatBytes, formatNumber } from '@/lib/format'

const VISIBLE_ROWS = 100

export function ResultsTable({ pages }: { pages: PageResult[] }) {
  if (pages.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No pages handled yet.</p>
  }
  const rows = pages.slice(0, VISIBLE_ROWS)
  return (
    <div className="space-y-2">
      <div className="relative overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[640px] text-left text-sm">
          <caption className="sr-only">Pages handled by the crawler, newest first</caption>
          <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Result</th>
              <th scope="col" className="px-3 py-2 font-medium">Depth</th>
              <th scope="col" className="px-3 py-2 font-medium">Page</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Links</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Size</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((page, index) => {
              const { variant } = describeOutcome(page.outcome)
              return (
                <tr key={`${page.url}#${page.timestamp}#${index}`} className="hover:bg-muted/40">
                  <td className="px-3 py-2 align-top">
                    <Badge variant={variant}>{describeResult(page)}</Badge>
                  </td>
                  <td className="px-3 py-2 align-top tabular-nums">{page.depth}</td>
                  <td className="max-w-[28rem] px-3 py-2 align-top">
                    {page.title ? <p className="truncate font-medium">{page.title}</p> : null}
                    <p className="truncate font-mono text-xs text-muted-foreground" title={page.url}>
                      {page.url}
                    </p>
                    {page.error && page.outcome !== 'ok' ? <p className="mt-1 text-xs text-muted-foreground">{page.error}</p> : null}
                  </td>
                  <td className="px-3 py-2 text-right align-top tabular-nums">
                    {page.outcome === 'ok' ? `${formatNumber(page.linksFound)} (${formatNumber(page.linksQueued)} new)` : '–'}
                  </td>
                  <td className="px-3 py-2 text-right align-top tabular-nums">{page.bytes > 0 ? formatBytes(page.bytes) : '–'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pages.length > VISIBLE_ROWS ? (
        <p className="text-xs text-muted-foreground">
          Showing the newest {VISIBLE_ROWS} of {formatNumber(pages.length)} results kept in memory.
        </p>
      ) : null}
    </div>
  )
}
