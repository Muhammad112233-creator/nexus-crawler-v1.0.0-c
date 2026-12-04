import { screen, within } from '@testing-library/react'
import { act } from 'react'
import { renderApp, resetAppState } from '@/test/render-app'
import { useMetricsStore } from '@/store/metrics-store'

/** The badge is the parent of the visually hidden "Crawl status:" prefix. */
function statusBadge() {
  return screen.getByText('Crawl status:', { exact: false }).parentElement as HTMLElement
}

async function renderDashboard() {
  renderApp('/')
  await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
}

describe('Dashboard', () => {
  beforeEach(() => {
    resetAppState()
  })

  it('shows honest zero and empty states before any crawl has run', async () => {
    await renderDashboard()
    expect(statusBadge()).toHaveTextContent('Crawl status: Idle')
    for (const label of ['Pages discovered', 'Pages processed', 'Unique leads', 'Failed requests', 'Queue size']) {
      expect(screen.getByRole('group', { name: label })).toHaveTextContent('0')
    }
    expect(screen.getByRole('group', { name: 'Crawl duration' })).toHaveTextContent('<1s')
    expect(screen.getByRole('group', { name: 'Success rate' })).toHaveTextContent('Not available yet')
    expect(screen.getByText('No activity yet')).toBeInTheDocument()
    expect(screen.getByText('No lead data yet')).toBeInTheDocument()
    expect(screen.getByText('No pages crawled yet')).toBeInTheDocument()
  })

  it('links to the main actions', async () => {
    await renderDashboard()
    expect(screen.getByRole('link', { name: /New crawl/ })).toHaveAttribute('href', '/new-crawl')
    expect(screen.getByRole('link', { name: /Extraction rules/ })).toHaveAttribute('href', '/extraction-rules')
  })

  it('reflects live store updates in metrics, status, feed and chart', async () => {
    await renderDashboard()
    act(() => {
      const store = useMetricsStore.getState()
      store.setMetrics({
        status: 'running',
        pagesDiscovered: 1234,
        pagesProcessed: 200,
        uniqueLeads: 42,
        failedRequests: 20,
        queueSize: 15,
        durationMs: 65_000,
      })
      store.pushActivity({
        id: 'a1',
        timestamp: Date.UTC(2026, 10, 24, 7, 0, 0),
        level: 'success',
        message: 'Fetched page',
        url: 'https://example.test/contact',
      })
      store.pushActivity({
        id: 'a2',
        timestamp: Date.UTC(2026, 10, 24, 7, 0, 1),
        level: 'error',
        message: 'Request timed out',
      })
      store.pushLeadPoint({ time: Date.UTC(2026, 10, 24, 7, 0, 0), leads: 1 })
      store.pushLeadPoint({ time: Date.UTC(2026, 10, 24, 7, 0, 5), leads: 42 })
    })

    expect(statusBadge()).toHaveTextContent('Crawl status: Running')
    expect(screen.getByRole('group', { name: 'Pages discovered' })).toHaveTextContent('1,234')
    expect(screen.getByRole('group', { name: 'Unique leads' })).toHaveTextContent('42')
    expect(screen.getByRole('group', { name: 'Queue size' })).toHaveTextContent('15')
    expect(screen.getByRole('group', { name: 'Crawl duration' })).toHaveTextContent('1m 5s')
    expect(screen.getByRole('group', { name: 'Success rate' })).toHaveTextContent('90.0%')

    const log = screen.getByRole('log', { name: 'Crawl activity' })
    const items = within(log).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    // Newest first.
    expect(items[0]).toHaveTextContent('Request timed out')
    expect(items[1]).toHaveTextContent('Fetched page')
    expect(items[1]).toHaveTextContent('https://example.test/contact')
    expect(screen.queryByText('No activity yet')).not.toBeInTheDocument()

    expect(
      screen.getByRole('img', { name: /Lead discovery chart.*from 1 to 42 across 2 samples/ }),
    ).toBeInTheDocument()
    expect(screen.queryByText('No lead data yet')).not.toBeInTheDocument()
  })

  it('renders activity text as plain text, never as HTML', async () => {
    await renderDashboard()
    act(() => {
      useMetricsStore.getState().pushActivity({
        id: 'x',
        timestamp: Date.now(),
        level: 'warning',
        message: '<img src=x onerror="window.__pwned=1"> <b>bold</b>',
        url: 'https://example.test/?q=<script>alert(1)</script>',
      })
    })
    const log = screen.getByRole('log', { name: 'Crawl activity' })
    expect(log.querySelector('img, b, script')).toBeNull()
    expect(log).toHaveTextContent('<img src=x onerror="window.__pwned=1"> <b>bold</b>')
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined()
  })
})
