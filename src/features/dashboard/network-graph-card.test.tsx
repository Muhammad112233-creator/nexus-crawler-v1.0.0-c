import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import type { PageResult } from '@/crawler/types'
import { NetworkGraphCard } from '@/features/dashboard/network-graph-card'
import { initialCrawlSession, useCrawlStore } from '@/store/crawl-store'

const page = (path: string, foundOn: string | null, depth: number, timestamp: number, outcome: PageResult['outcome'] = 'ok'): PageResult => ({
  url: `http://s.test${path}`, depth, foundOn: foundOn === null ? null : `http://s.test${foundOn}`, outcome, status: outcome === 'ok' ? 200 : null, contentType: 'text/html', bytes: 1,
  durationMs: 1, title: path === '/a' ? 'About us' : null, linksFound: 0, linksQueued: 0, attempts: 1, timestamp,
})

beforeEach(() => useCrawlStore.setState({ ...initialCrawlSession }))

describe('NetworkGraphCard', () => {
  it('draws nothing and says so when no page has been crawled', () => {
    render(<NetworkGraphCard />)
    expect(screen.getByText('No pages crawled yet')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /Crawl network with/ })).not.toBeInTheDocument()
  })

  it('draws one control per real page and explains what the lines mean', () => {
    act(() => useCrawlStore.setState({ pages: [page('/a1', '/a', 2, 4), page('/b', '/', 1, 3, 'robots_disallowed'), page('/a', '/', 1, 2), page('/', null, 0, 1)] }))
    render(<NetworkGraphCard />)
    const graph = screen.getByRole('group', { name: 'Crawl network with 4 pages' })
    expect(within(graph).getAllByRole('button')).toHaveLength(4)
    expect(screen.getByText(/Lines show where a page was first found, not every link/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('Failed')
  })

  it('selecting a page shows where it was found and the route back to the start', async () => {
    act(() => useCrawlStore.setState({ pages: [page('/a1', '/a', 2, 4), page('/a', '/', 1, 2), page('/', null, 0, 1)] }))
    render(<NetworkGraphCard />)
    const node = screen.getByRole('button', { name: /s\.test\/a1, depth 2/ })
    node.focus()
    await userEvent.keyboard('{Enter}')
    expect(node).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByText('http://s.test/a1').some((element) => element.tagName === 'DD')).toBe(true)
    expect(screen.getByText('s.test → s.test/a → s.test/a1')).toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    expect(node).toHaveAttribute('aria-pressed', 'false')
  })

  it('says when it shows only part of a big crawl', () => {
    const many = Array.from({ length: 200 }, (_, i) => page(`/p${i}`, '/', 1, i + 2))
    act(() => useCrawlStore.setState({ pages: [...many.reverse(), page('/', null, 0, 1)] }))
    render(<NetworkGraphCard />)
    expect(screen.getByText(/Showing the 120 shallowest of 201 pages/)).toBeInTheDocument()
  })

  it('zoom controls respect their limits', async () => {
    act(() => useCrawlStore.setState({ pages: [page('/', null, 0, 1)] }))
    render(<NetworkGraphCard />)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    for (let i = 0; i < 4; i += 1) await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Reset view' }))
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
  })
})
