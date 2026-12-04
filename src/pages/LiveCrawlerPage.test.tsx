import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetCrawlSession, setCrawlDepsFactory, startCrawl, stopCrawl } from '@/crawler/session'
import { useCrawlStore } from '@/store/crawl-store'
import { createVirtualClock, makeConfig, tick } from '@/test/crawl-helpers'
import { createMockSite } from '@/test/mock-site'
import { renderApp, resetAppState } from '@/test/render-app'

async function renderPage() {
  renderApp('/live-crawler')
  await screen.findByRole('heading', { level: 1, name: 'Live Crawler' })
}

function run(site: ReturnType<typeof createMockSite>, overrides = {}) {
  const clock = createVirtualClock()
  setCrawlDepsFactory(() => ({ fetch: site.fetch, now: clock.now, sleep: clock.sleep }))
  const result = startCrawl(makeConfig(overrides))
  expect(result.ok).toBe(true)
}

describe('Live Crawler page', () => {
  beforeEach(() => {
    resetCrawlSession()
    resetAppState()
  })

  afterEach(async () => {
    stopCrawl()
    await tick(20)
    resetCrawlSession()
    setCrawlDepsFactory(null)
  })

  it('shows an honest empty state when nothing has run', async () => {
    await renderPage()
    expect(screen.getByText('No crawl is running')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /New crawl/ })).toHaveAttribute('href', '/new-crawl')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument()
  })

  it('shows statistics, results and the log for a finished crawl', async () => {
    run(createMockSite())
    await renderPage()
    await waitFor(() => expect(useCrawlStore.getState().status).toBe('completed'), { timeout: 5000 })

    const stats = await screen.findByRole('region', { name: 'Crawl statistics' })
    expect(within(stats).getByRole('group', { name: 'Fetched' })).toHaveTextContent('13')
    expect(within(stats).getByRole('group', { name: 'Skipped' })).toHaveTextContent('1')
    expect(within(stats).getByRole('group', { name: 'Failed' })).toHaveTextContent('0')
    expect(screen.getByRole('progressbar', { name: 'Page budget used' })).toBeInTheDocument()

    const table = screen.getByRole('table', { name: /Pages handled/ })
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 14)
    expect(within(table).getByText('Blocked by robots.txt')).toBeInTheDocument()
    expect(screen.getByRole('log', { name: 'Crawl log' })).toBeInTheDocument()
    expect(screen.getByText('Crawl completed.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear results' })).toBeInTheDocument()
  })

  it('pauses, resumes and stops from the buttons', async () => {
    const user = userEvent.setup()
    const site = createMockSite({ fixtures: false, routes: { '/': { hang: true }, '/robots.txt': { status: 404 } } })
    run(site, { timeoutMs: 60_000 })
    await renderPage()

    await user.click(screen.getByRole('button', { name: /Pause/ }))
    expect(await screen.findByRole('button', { name: /Resume/ })).toBeInTheDocument()
    expect(screen.getByText('Crawl status:', { exact: false }).parentElement).toHaveTextContent('Paused')

    await user.click(screen.getByRole('button', { name: /Resume/ }))
    expect(await screen.findByRole('button', { name: /Pause/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Stop/ }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Pause/ })).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: /New crawl/ })).toHaveAttribute('href', '/new-crawl')
  })

  it('explains failures without claiming a cause the browser cannot know', async () => {
    const site = createMockSite({ fixtures: false, routes: { '/': { networkError: true }, '/robots.txt': { status: 404 } } })
    run(site)
    await renderPage()
    await waitFor(() => expect(useCrawlStore.getState().status).toBe('completed'), { timeout: 5000 })
    expect(await screen.findByText('No response (network or CORS)')).toBeInTheDocument()
    expect(screen.getAllByText(/does not allow this app to read it \(CORS\)/).length).toBeGreaterThan(0)
  })

  it('offers to continue a stopped crawl', async () => {
    const user = userEvent.setup()
    const paths = Array.from({ length: 4 }, (_, i) => `/z${i}`)
    const routes = Object.fromEntries(paths.map((path) => [path, { body: 'x', delayMs: 250 }]))
    const site = createMockSite({ fixtures: false, routes: { '/': { body: paths.map((p) => `<a href="${p}">x</a>`).join('') }, '/robots.txt': { status: 404 }, ...routes } })
    run(site)
    await renderPage()
    // Pages answer slowly (250 ms each), so the crawl is still running when Stop is clicked.
    await waitFor(() => expect(useCrawlStore.getState().stats?.processed ?? 0).toBeGreaterThanOrEqual(2), { timeout: 5000 })
    await user.click(screen.getByRole('button', { name: /Stop/ }))
    const next = await screen.findByRole('button', { name: /Continue crawl/ })
    await act(async () => {
      await user.click(next)
    })
    await waitFor(() => expect(useCrawlStore.getState().status).toBe('completed'), { timeout: 8000 })
    expect(useCrawlStore.getState().stats?.succeeded).toBe(5)
  }, 20_000)
})
