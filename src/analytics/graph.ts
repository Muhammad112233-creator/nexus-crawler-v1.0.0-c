import type { PageOutcome, PageResult } from '@/crawler/types'

/**
 * The crawl network: every fetched page is a node, and a line joins a page to the page it was first found on.
 * That is a discovery tree, not the full web of links: a page linked from five places is drawn once, under the
 * first page that led to it. It only contains pages the crawler actually requested.
 */

export interface GraphNode {
  id: string
  url: string
  /** Short text for the node: path or host. */
  label: string
  depth: number
  outcome: PageOutcome
  title: string | null
  children: number
  x: number
  y: number
}

export interface GraphEdge {
  from: string
  to: string
}

export interface CrawlGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
  /** Pages fetched in total, so the view can say when it shows only part of them. */
  totalPages: number
  size: number
}

export const MAX_GRAPH_NODES = 120
export const GRAPH_SIZE = 600

const labelOf = (url: string): string => {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname === '/' ? '' : parsed.pathname
    return `${parsed.host}${path}`.slice(0, 40)
  } catch {
    return url.slice(0, 40)
  }
}

/**
 * Lays the tree out in rings: roots in the middle, each depth one ring further out, and every subtree given an
 * angle in proportion to the pages below it. The result is the same for the same pages, so nothing jumps around
 * as a crawl grows.
 */
export function buildCrawlGraph(pages: readonly PageResult[], maxNodes = MAX_GRAPH_NODES, size = GRAPH_SIZE): CrawlGraph {
  // Pages arrive newest first; the oldest pages are the shallowest, so start from the end.
  const unique = new Map<string, PageResult>()
  for (const page of [...pages].reverse()) if (!unique.has(page.url)) unique.set(page.url, page)
  const ordered = [...unique.values()].sort((a, b) => a.depth - b.depth || a.timestamp - b.timestamp)
  const kept = ordered.slice(0, maxNodes)
  const keptUrls = new Set(kept.map((page) => page.url))

  const parentOf = new Map<string, string>()
  const kids = new Map<string, string[]>()
  const roots: string[] = []
  for (const page of kept) {
    const parent = page.foundOn
    if (parent !== null && keptUrls.has(parent) && parent !== page.url) {
      parentOf.set(page.url, parent)
      kids.set(parent, [...(kids.get(parent) ?? []), page.url])
    } else roots.push(page.url)
  }

  const weight = new Map<string, number>()
  const weigh = (url: string, seen = new Set<string>()): number => {
    if (seen.has(url)) return 1
    seen.add(url)
    const w = 1 + (kids.get(url) ?? []).reduce((sum, child) => sum + weigh(child, seen), 0)
    weight.set(url, w)
    return w
  }
  for (const root of roots) weigh(root)

  const centre = size / 2
  const deepest = Math.max(0, ...kept.map((page) => page.depth - (kept[0]?.depth ?? 0)))
  const ring = (centre - 40) / Math.max(1, deepest + (roots.length > 1 ? 1 : 0))
  const position = new Map<string, { x: number; y: number }>()
  const place = (url: string, from: number, to: number, level: number): void => {
    const angle = (from + to) / 2
    const radius = level * ring
    position.set(url, { x: centre + Math.cos(angle) * radius, y: centre + Math.sin(angle) * radius })
    const children = kids.get(url) ?? []
    const total = children.reduce((sum, child) => sum + (weight.get(child) ?? 1), 0)
    let cursor = from
    for (const child of children) {
      const span = ((to - from) * (weight.get(child) ?? 1)) / Math.max(1, total)
      place(child, cursor, cursor + span, level + 1)
      cursor += span
    }
  }
  if (roots.length === 1) {
    position.set(roots[0] as string, { x: centre, y: centre })
    const children = kids.get(roots[0] as string) ?? []
    const total = children.reduce((sum, child) => sum + (weight.get(child) ?? 1), 0)
    let cursor = -Math.PI / 2
    for (const child of children) {
      const span = (Math.PI * 2 * (weight.get(child) ?? 1)) / Math.max(1, total)
      place(child, cursor, cursor + span, 1)
      cursor += span
    }
  } else {
    const total = roots.reduce((sum, root) => sum + (weight.get(root) ?? 1), 0)
    let cursor = -Math.PI / 2
    for (const root of roots) {
      const span = (Math.PI * 2 * (weight.get(root) ?? 1)) / Math.max(1, total)
      place(root, cursor, cursor + span, 1)
      cursor += span
    }
  }

  const nodes: GraphNode[] = kept.map((page) => ({
    id: page.url,
    url: page.url,
    label: labelOf(page.url),
    depth: page.depth,
    outcome: page.outcome,
    title: page.title,
    children: kids.get(page.url)?.length ?? 0,
    ...(position.get(page.url) ?? { x: centre, y: centre }),
  }))
  const edges: GraphEdge[] = [...parentOf.entries()].map(([to, from]) => ({ from, to }))
  return { nodes, edges, totalPages: unique.size, size }
}

/** The ids on the way from a node back to the page the crawl started on, the node first. */
export function pathToRoot(graph: CrawlGraph, id: string): string[] {
  const parent = new Map(graph.edges.map((edge) => [edge.to, edge.from]))
  const path: string[] = []
  let current: string | undefined = id
  while (current !== undefined && !path.includes(current)) {
    path.push(current)
    current = parent.get(current)
  }
  return path
}
