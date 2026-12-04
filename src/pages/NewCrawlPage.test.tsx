import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { isCrawlActive, resetCrawlSession, setCrawlDepsFactory, stopCrawl } from '@/crawler/session'
import { DRAFT_STORAGE_KEY, useCrawlDraftStore } from '@/store/crawl-draft-store'
import { useCrawlStore } from '@/store/crawl-store'
import { createVirtualClock, tick } from '@/test/crawl-helpers'
import { createMockSite } from '@/test/mock-site'
import { renderApp, resetAppState } from '@/test/render-app'

async function renderPage() {
  renderApp('/new-crawl')
  await screen.findByRole('heading', { level: 1, name: 'New Crawl' })
}

function fakeNetwork() {
  const site = createMockSite()
  const clock = createVirtualClock()
  setCrawlDepsFactory(() => ({ fetch: site.fetch, now: clock.now, sleep: clock.sleep }))
  return site
}

describe('New Crawl page', () => {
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

  it('explains what a browser-only crawler can and cannot reach', async () => {
    await renderPage()
    expect(screen.getByText(/does not say whether the cause was CORS or the network/)).toBeInTheDocument()
    expect(screen.getByText(/no proxy and no bypass/)).toBeInTheDocument()
  })

  it('does not start without the authorization confirmation and lists every problem', async () => {
    const user = userEvent.setup()
    fakeNetwork()
    await renderPage()
    await user.type(screen.getByLabelText(/Seed URLs/), 'ftp://example.com')
    await user.click(screen.getByRole('button', { name: /Start crawl/ }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The crawl was not started')
    expect(alert).toHaveTextContent(/authorized to crawl/)
    expect(alert).toHaveTextContent(/Seed URL 1/)
    expect(isCrawlActive()).toBe(false)
    expect(screen.getByRole('heading', { level: 1, name: 'New Crawl' })).toBeInTheDocument()
  })

  it('locks robots.txt on for the "terms allow it" basis and unlocks it for owners', async () => {
    const user = userEvent.setup()
    await renderPage()
    const robots = screen.getByRole('switch', { name: 'Respect robots.txt' })
    expect(robots).toBeDisabled()
    expect(robots).toBeChecked()

    await user.selectOptions(screen.getByLabelText(/On what basis/), 'owner')
    expect(robots).toBeEnabled()
    await user.click(robots)
    expect(robots).not.toBeChecked()

    await user.selectOptions(screen.getByLabelText(/On what basis/), 'terms-reviewed')
    expect(screen.getByRole('switch', { name: 'Respect robots.txt' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Respect robots.txt' })).toBeDisabled()
  })

  it('fills in the local test site and warns about local addresses', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('button', { name: 'Use the local test site' }))
    expect(screen.getByLabelText(/Seed URLs/)).toHaveValue('http://localhost:4400/')
    expect(screen.getByText(/cannot see where a host name really points/)).toBeInTheDocument()
  })

  it('starts a crawl, moves to the Live Crawler and shows real results', async () => {
    const user = userEvent.setup()
    const site = fakeNetwork()
    await renderPage()
    await user.click(screen.getByRole('button', { name: 'Use the local test site' }))
    await user.click(screen.getByLabelText(/I confirm that I am authorized/))
    await user.click(screen.getByRole('button', { name: /Start crawl/ }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Live Crawler' })).toBeInTheDocument()
    await waitFor(() => expect(useCrawlStore.getState().status).toBe('completed'), { timeout: 5000 })
    expect(await screen.findByRole('table', { name: /Pages handled by the crawler/ })).toBeInTheDocument()
    expect(site.pageCalls().length).toBe(13)
    expect(useCrawlStore.getState().config?.authorization).toMatchObject({ confirmed: true, basis: 'owner' })
  })

  it('remembers the form but never the authorization checkbox', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.type(screen.getByLabelText(/Seed URLs/), 'https://example.com/')
    await user.click(screen.getByLabelText(/I confirm that I am authorized/))
    expect(useCrawlDraftStore.getState().values.authorized).toBe(true)

    const saved = JSON.parse(window.localStorage.getItem(DRAFT_STORAGE_KEY) ?? '{}') as { state?: { values?: { seedsText?: string; authorized?: boolean } } }
    expect(saved.state?.values?.seedsText).toBe('https://example.com/')
    expect(saved.state?.values?.authorized).toBe(false)
  })

  it('refuses to start while a crawl is running', async () => {
    const user = userEvent.setup()
    const site = createMockSite({ fixtures: false, routes: { '/': { hang: true }, '/robots.txt': { status: 404 } } })
    const clock = createVirtualClock()
    setCrawlDepsFactory(() => ({ fetch: site.fetch, now: clock.now, sleep: clock.sleep }))
    await renderPage()
    await user.click(screen.getByRole('button', { name: 'Use the local test site' }))
    await user.click(screen.getByLabelText(/I confirm that I am authorized/))
    await user.click(screen.getByRole('button', { name: /Start crawl/ }))
    await screen.findByRole('heading', { level: 1, name: 'Live Crawler' })
    await user.click(screen.getByRole('link', { name: 'New Crawl' }))
    await screen.findByRole('heading', { level: 1, name: 'New Crawl' })
    expect(screen.getByRole('button', { name: /Start crawl/ })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Open Live Crawler' })).toHaveAttribute('href', '/live-crawler')
  })
})
