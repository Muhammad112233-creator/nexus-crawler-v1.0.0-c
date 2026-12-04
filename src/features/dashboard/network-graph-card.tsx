import { useMemo, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Minus, Network, Plus, RotateCcw } from 'lucide-react'
import { EmptyState } from '@/components/layout/empty-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { buildCrawlGraph, MAX_GRAPH_NODES, pathToRoot, type GraphNode } from '@/analytics/graph'
import type { PageOutcome } from '@/crawler/types'
import { describeResult } from '@/features/crawl/outcome'
import { formatNumber } from '@/lib/format'
import { useCrawlStore } from '@/store/crawl-store'

type Kind = 'fetched' | 'failed' | 'blocked'

/** Shape and colour both carry the meaning, so it survives colour blindness: circle, square, diamond. */
const kindOf = (outcome: PageOutcome): Kind => (outcome === 'ok' ? 'fetched' : outcome === 'robots_disallowed' || outcome === 'redirect_blocked' ? 'blocked' : 'failed')
const KIND_LABEL: Record<Kind, string> = { fetched: 'Fetched', failed: 'Failed', blocked: 'Not fetched (robots.txt or redirect)' }
const KIND_COLOR: Record<Kind, string> = { fetched: 'var(--color-primary)', failed: 'var(--color-destructive)', blocked: 'var(--color-warning)' }

function Marker({ node, selected, onPath }: { node: GraphNode; selected: boolean; onPath: boolean }) {
  const kind = kindOf(node.outcome)
  const r = node.depth === 0 ? 9 : 6
  const common = { fill: KIND_COLOR[kind], fillOpacity: selected ? 1 : onPath ? 0.85 : 0.55, stroke: selected ? 'var(--color-foreground)' : KIND_COLOR[kind], strokeWidth: selected ? 2.5 : 1.5 }
  if (kind === 'failed') return <rect x={node.x - r} y={node.y - r} width={r * 2} height={r * 2} rx={2} {...common} />
  if (kind === 'blocked') return <polygon points={`${node.x},${node.y - r - 1} ${node.x + r + 1},${node.y} ${node.x},${node.y + r + 1} ${node.x - r - 1},${node.y}`} {...common} />
  return <circle cx={node.x} cy={node.y} r={r} {...common} />
}

/**
 * The crawl network, drawn from pages the crawler really requested. Pick a page (mouse, touch or keyboard) to see
 * where it was found and the route back to the start page.
 */
export function NetworkGraphCard() {
  const pages = useCrawlStore((state) => state.pages)
  const reduce = useReducedMotion()
  const graph = useMemo(() => buildCrawlGraph(pages), [pages])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)

  const selected = graph.nodes.find((node) => node.id === selectedId) ?? null
  const path = useMemo(() => (selected ? new Set(pathToRoot(graph, selected.id)) : new Set<string>()), [graph, selected])
  const byId = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph])

  const view = graph.size / zoom
  const focus = selected ?? { x: graph.size / 2, y: graph.size / 2 }
  const origin = (value: number) => Math.min(graph.size - view, Math.max(0, value - view / 2))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Crawl network</CardTitle>
        <CardDescription>Each page joined to the page it was first found on.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {graph.nodes.length === 0 ? (
          <EmptyState
            icon={Network}
            title="No pages crawled yet"
            description="Run a crawl and every page it fetches appears here, joined to the page that led to it."
            className="bg-grid rounded-lg py-8"
          />
        ) : (
          <>
            <div className="relative overflow-hidden rounded-lg border bg-background/60">
              <svg
                viewBox={`${origin(focus.x)} ${origin(focus.y)} ${view} ${view}`}
                className="block aspect-square max-h-[28rem] w-full"
                role="group"
                aria-label={`Crawl network with ${graph.nodes.length} pages`}
                style={{ transition: reduce ? 'none' : 'all 0.25s ease' }}
                onKeyDown={(event) => event.key === 'Escape' && setSelectedId(null)}
              >
                {graph.edges.map((edge) => {
                  const from = byId.get(edge.from)
                  const to = byId.get(edge.to)
                  if (!from || !to) return null
                  const lit = path.has(edge.from) && path.has(edge.to)
                  return <line key={`${edge.from}>${edge.to}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={lit ? 'var(--color-primary)' : 'var(--color-border)'} strokeWidth={lit ? 2.5 : 1.25} />
                })}
                {graph.nodes.map((node) => (
                  <g
                    key={node.id}
                    tabIndex={0}
                    role="button"
                    aria-pressed={node.id === selectedId}
                    aria-label={`${node.label}, depth ${node.depth}, ${describeResult({ outcome: node.outcome, status: null })}`}
                    className="cursor-pointer outline-none [&:focus-visible_.ring]:opacity-100"
                    onClick={() => setSelectedId(node.id === selectedId ? null : node.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        setSelectedId(node.id === selectedId ? null : node.id)
                      }
                    }}
                  >
                    <circle className="ring opacity-0" cx={node.x} cy={node.y} r={15} fill="none" stroke="var(--color-foreground)" strokeWidth={2} strokeDasharray="3 3" />
                    <circle cx={node.x} cy={node.y} r={14} fill="transparent" />
                    <Marker node={node} selected={node.id === selectedId} onPath={path.has(node.id)} />
                    <title>{`${node.url}`}</title>
                  </g>
                ))}
              </svg>
              <div className="absolute top-2 right-2 flex gap-1">
                <Button size="icon" variant="secondary" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))}><Plus aria-hidden="true" /></Button>
                <Button size="icon" variant="secondary" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}><Minus aria-hidden="true" /></Button>
                <Button size="icon" variant="secondary" aria-label="Reset view" onClick={() => { setZoom(1); setSelectedId(null) }}><RotateCcw aria-hidden="true" /></Button>
              </div>
            </div>

            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legend">
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" aria-hidden="true" /> {KIND_LABEL.fetched}</li>
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-destructive" aria-hidden="true" /> {KIND_LABEL.failed}</li>
              <li className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 bg-warning" aria-hidden="true" /> {KIND_LABEL.blocked}</li>
            </ul>

            <p className="text-xs text-muted-foreground">
              {graph.totalPages > graph.nodes.length
                ? `Showing the ${formatNumber(graph.nodes.length)} shallowest of ${formatNumber(graph.totalPages)} pages (the view is limited to ${MAX_GRAPH_NODES}). `
                : `${formatNumber(graph.nodes.length)} page${graph.nodes.length === 1 ? '' : 's'}. `}
              Lines show where a page was first found, not every link between pages.
            </p>

            <div aria-live="polite" className="min-h-16 rounded-lg border bg-card/60 p-3 text-sm">
              {selected ? (
                <dl className="grid gap-x-3 gap-y-1 sm:grid-cols-[auto_1fr]">
                  <dt className="text-muted-foreground">Page</dt>
                  <dd className="font-mono text-xs break-all">{selected.url}</dd>
                  {selected.title ? (<><dt className="text-muted-foreground">Title</dt><dd className="break-words">{selected.title}</dd></>) : null}
                  <dt className="text-muted-foreground">Result</dt>
                  <dd>{describeResult({ outcome: selected.outcome, status: null })} · depth {selected.depth} · {selected.children} page{selected.children === 1 ? '' : 's'} found from it</dd>
                  <dt className="text-muted-foreground">Route</dt>
                  <dd className="break-all">{pathToRoot(graph, selected.id).reverse().map((id) => byId.get(id)?.label ?? id).join(' → ')}</dd>
                </dl>
              ) : (
                <p className="text-muted-foreground">Select a page to see where it was found. Keyboard: Tab to a page, Enter to select, Escape to clear.</p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
