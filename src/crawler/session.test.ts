import { clearCrawlQueue, isCrawlActive, pauseCrawl, resetCrawlSession, resumeCrawl, resumeStoppedCrawl, setCrawlDepsFactory, startCrawl, stopCrawl } from '@/crawler/session'
import { createRule, DEFAULT_RULE_SET } from '@/extraction/ruleset'
import { useCrawlStore } from '@/store/crawl-store'
import { useHistoryStore } from '@/store/history-store'
import { useLeadsStore } from '@/store/leads-store'
import { useRulesStore } from '@/store/rules-store'
import { initialMetrics, useMetricsStore } from '@/store/metrics-store'
import { createVirtualClock, makeConfig, tick } from '@/test/crawl-helpers'
import { createMockSite, type MockSite } from '@/test/mock-site'

function useSite(site: MockSite) {
  const clock = createVirtualClock()
  setCrawlDepsFactory(() => ({ fetch: site.fetch, now: clock.now, sleep: clock.sleep }))
}

const waitFor = async (condition: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!condition()) {
    if (Date.now() > end) throw new Error('Timed out waiting for condition')
    await tick(10)
  }
}

beforeEach(() => {
  useHistoryStore.getState().clear()
  useLeadsStore.getState().clearAll()
  useLeadsStore.getState().clearSuppressions()
  resetCrawlSession()
})

afterEach(async () => {
  stopCrawl()
  await tick(20)
  resetCrawlSession()
  setCrawlDepsFactory(null)
  useMetricsStore.setState({ metrics: initialMetrics, activity: [], leadTimeline: [] })
  useLeadsStore.getState().clearAll()
})

describe('crawl session', () => {
  it('runs a crawl and mirrors it into the crawl store and the dashboard metrics', async () => {
    useSite(createMockSite())
    const result = startCrawl(makeConfig())
    expect(result.ok).toBe(true)
    await waitFor(() => useCrawlStore.getState().status === 'completed')

    const crawl = useCrawlStore.getState()
    expect(crawl.stats?.succeeded).toBe(13)
    expect(crawl.pages).toHaveLength(14) // 13 fetched + the robots-blocked page
    expect(crawl.pages[0]?.timestamp).toBeGreaterThanOrEqual(crawl.pages.at(-1)?.timestamp ?? 0)
    expect(crawl.logs.length).toBeGreaterThan(10)
    expect(crawl.config?.allowedOrigins).toEqual(['http://localhost:4400'])

    const { metrics, activity } = useMetricsStore.getState()
    expect(metrics).toMatchObject({ status: 'completed', pagesProcessed: 13, pagesDiscovered: 14, failedRequests: 0, queueSize: 0 })
    expect(activity.length).toBeGreaterThan(10)
    expect(activity[0]?.timestamp).toBeGreaterThanOrEqual(activity.at(-1)?.timestamp ?? 0)
  })

  it('rejects an invalid configuration with readable errors and changes nothing', () => {
    const result = startCrawl(makeConfig({ seedUrls: ['ftp://nope'], authorization: { confirmed: false, basis: 'owner', confirmedAt: 1 } }))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.join(' ')).toMatch(/authorized/)
      expect(result.errors.join(' ')).toMatch(/Seed URL 1/)
    }
    expect(useCrawlStore.getState().status).toBe('idle')
    expect(isCrawlActive()).toBe(false)
  })

  it('refuses to start a second crawl while one is active', async () => {
    useSite(createMockSite({ fixtures: false, routes: { '/': { hang: true }, '/robots.txt': { status: 404 } } }))
    expect(startCrawl(makeConfig({ timeoutMs: 60_000 })).ok).toBe(true)
    await tick()
    expect(isCrawlActive()).toBe(true)
    const second = startCrawl(makeConfig())
    expect(second.ok).toBe(false)
    if (!second.ok) expect(second.errors[0]).toMatch(/already running/)
  })

  it('passes validation warnings for local addresses back to the caller', () => {
    useSite(createMockSite({ fixtures: false, routes: { '/': { body: 'x' }, '/robots.txt': { status: 404 } } }))
    const result = startCrawl(makeConfig({ maxDepth: 0 }))
    expect(result.ok && result.warnings.join(' ')).toMatch(/DNS rebinding/)
  })

  it('pauses, resumes and stops', async () => {
    const paths = Array.from({ length: 6 }, (_, i) => `/p${i}`)
    const pages = Object.fromEntries(paths.map((path) => [path, { body: 'x', delayMs: 15 }]))
    useSite(createMockSite({ fixtures: false, routes: { '/': { body: paths.map((p) => `<a href="${p}">x</a>`).join('') }, '/robots.txt': { status: 404 }, ...pages } }))
    startCrawl(makeConfig())
    pauseCrawl()
    expect(useCrawlStore.getState().status).toBe('paused')
    expect(isCrawlActive()).toBe(true)
    resumeCrawl()
    expect(useCrawlStore.getState().status).toBe('running')
    stopCrawl()
    expect(useCrawlStore.getState().status).toBe('stopped')
    await waitFor(() => !isCrawlActive())
  })

  it('continues a stopped crawl from its queue without repeating pages', async () => {
    const paths = Array.from({ length: 5 }, (_, i) => `/r${i}`)
    const pages = Object.fromEntries(paths.map((path) => [path, { body: 'x', delayMs: 100 }]))
    const site = createMockSite({ fixtures: false, routes: { '/': { body: paths.map((p) => `<a href="${p}">x</a>`).join('') }, '/robots.txt': { status: 404 }, ...pages } })
    useSite(site)
    startCrawl(makeConfig())
    await waitFor(() => (useCrawlStore.getState().stats?.processed ?? 0) >= 2)
    stopCrawl()
    await waitFor(() => useCrawlStore.getState().canResume || useCrawlStore.getState().status === 'completed')
    expect(useCrawlStore.getState().status).toBe('stopped')
    expect(useCrawlStore.getState().canResume).toBe(true)
    // A request that was cancelled mid-flight is legitimately asked for again; finished pages must not be.
    const finished = new Set(useCrawlStore.getState().pages.map((page) => page.url))
    const callsBeforeResume = site.pageCalls().length
    expect(resumeStoppedCrawl()).toBe(true)
    await waitFor(() => useCrawlStore.getState().status === 'completed')
    expect(useCrawlStore.getState().stats?.succeeded).toBe(6)
    const afterResume = site.pageCalls().slice(callsBeforeResume)
    expect(afterResume.some((url) => finished.has(url))).toBe(false)
    expect(finished.size).toBeGreaterThanOrEqual(2)
    expect(resumeStoppedCrawl()).toBe(false)
  })

  it('clears the queue on request', async () => {
    const paths = Array.from({ length: 6 }, (_, i) => `/c${i}`)
    const site = createMockSite({ fixtures: false, routes: { '/': { body: paths.map((p) => `<a href="${p}">x</a>`).join('') }, '/robots.txt': { status: 404 }, ...Object.fromEntries(paths.map((p) => [p, { body: 'x', delayMs: 100 }])) } })
    useSite(site)
    startCrawl(makeConfig())
    await waitFor(() => (useCrawlStore.getState().stats?.queueSize ?? 0) > 0)
    expect(clearCrawlQueue()).toBeGreaterThan(0)
    await waitFor(() => useCrawlStore.getState().status === 'completed')
    expect(useCrawlStore.getState().stats?.skipped).toBeGreaterThan(0)
  })

  it('resetCrawlSession wipes results only when no crawl is active', async () => {
    useSite(createMockSite({ fixtures: false, routes: { '/': { body: 'x' }, '/robots.txt': { status: 404 } } }))
    startCrawl(makeConfig({ maxDepth: 0 }))
    await waitFor(() => useCrawlStore.getState().status === 'completed')
    resetCrawlSession()
    expect(useCrawlStore.getState().status).toBe('idle')
    expect(useCrawlStore.getState().pages).toEqual([])
    expect(useMetricsStore.getState().metrics.status).toBe('idle')
  })

  it('asks the browser to confirm before leaving while a crawl runs', async () => {
    useSite(createMockSite({ fixtures: false, routes: { '/': { hang: true }, '/robots.txt': { status: 404 } } }))
    startCrawl(makeConfig({ timeoutMs: 60_000 }))
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    stopCrawl()
    await waitFor(() => !isCrawlActive())
    const after = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(after)
    expect(after.defaultPrevented).toBe(false)
  })

  describe('extraction', () => {
    afterEach(() => useRulesStore.getState().reset())

    it('runs every fetched page through the rules and merges duplicates into leads', async () => {
      useSite(createMockSite())
      startCrawl(makeConfig())
      await waitFor(() => useCrawlStore.getState().status === 'completed')

      const records = useCrawlStore.getState().records
      expect(records.map((record) => record.sourceUrl.replace('http://localhost:4400', '')).sort()).toEqual(['/', '/contact.html'])
      const contact = records.find((record) => record.sourceUrl.endsWith('/contact.html'))
      expect(contact?.fields.emails.map((e) => e.value)).toEqual(['info@acme.example'])
      expect(contact?.fields.phones.map((p) => p.value)).toEqual(['+924235550100'])
      expect(contact?.fields.city?.value).toBe('Lahore')
      expect(contact?.fields.socials.map((s) => s.value.platform).sort()).toEqual(['facebook', 'linkedin'])
      // Both pages describe the same business (shared email), so they become one lead with two sources.
      const { leads, totals } = useLeadsStore.getState()
      expect(leads).toHaveLength(1)
      expect(leads[0]?.sources).toHaveLength(2)
      expect(totals).toMatchObject({ added: 1, merged: 1 })
      expect(useMetricsStore.getState().metrics.uniqueLeads).toBe(1)
      // A baseline sample at the start (0 leads) and one when the first lead appeared.
      expect(useMetricsStore.getState().leadTimeline.map((point) => point.leads)).toEqual([0, 1])
    })

    it('applies the rules that were saved when the crawl started, not later edits', async () => {
      useRulesStore.getState().setRuleSet({
        ...DEFAULT_RULE_SET,
        rules: [createRule({ id: 'a', label: 'Heading', target: 'name', selector: 'h1' })],
      })
      useSite(createMockSite({ fixtures: false, routes: { '/': { body: '<h1>First</h1><a href="mailto:a@b.example">m</a><a href="/two">2</a>' }, '/two': { body: '<h1>Second</h1><a href="mailto:c@d.example">m</a>', delayMs: 40 }, '/robots.txt': { status: 404 } } }))
      startCrawl(makeConfig())
      useRulesStore.getState().updateRule('a', { selector: 'h2' }) // too late for this crawl
      await waitFor(() => useCrawlStore.getState().status === 'completed')
      expect(useCrawlStore.getState().records.map((r) => r.fields.name?.value).sort()).toEqual(['First', 'Second'])
    })

    it('records the crawl in history: running at first, then the final statistics and lead counts', async () => {
      useSite(createMockSite())
      startCrawl(makeConfig())
      expect(useHistoryStore.getState().entries).toHaveLength(1)
      expect(useHistoryStore.getState().entries[0]).toMatchObject({ status: 'running', seedUrls: ['http://localhost:4400/'] })
      await waitFor(() => useCrawlStore.getState().status === 'completed')
      await waitFor(() => useHistoryStore.getState().entries[0]?.status === 'completed')
      const entry = useHistoryStore.getState().entries[0]!
      expect(entry.finishedAt).not.toBeNull()
      expect(entry.stats.succeeded).toBeGreaterThan(0)
      expect(entry.leads).toMatchObject({ added: 1, merged: 1 })
      expect(entry.log.length).toBeGreaterThan(0)
      expect(entry.rulesName).toBeTruthy()
    })

    it('a stopped crawl is recorded as stopped and returns to running when resumed', async () => {
      const paths = Array.from({ length: 6 }, (_, i) => `/h${i}`)
      useSite(createMockSite({ fixtures: false, routes: { '/': { body: paths.map((p) => `<a href="${p}">x</a>`).join('') }, '/robots.txt': { status: 404 }, ...Object.fromEntries(paths.map((p) => [p, { body: 'x', delayMs: 80 }])) } }))
      startCrawl(makeConfig())
      await waitFor(() => (useCrawlStore.getState().stats?.queueSize ?? 0) > 0)
      stopCrawl()
      await waitFor(() => useHistoryStore.getState().entries[0]?.status === 'stopped')
      expect(useHistoryStore.getState().entries).toHaveLength(1)
      expect(useHistoryStore.getState().entries[0]?.finishedAt).not.toBeNull()
      expect(resumeStoppedCrawl()).toBe(true)
      expect(useHistoryStore.getState().entries[0]).toMatchObject({ status: 'running', finishedAt: null })
      await waitFor(() => useHistoryStore.getState().entries[0]?.status === 'completed')
      expect(useHistoryStore.getState().entries).toHaveLength(1)
    })

    it('leads survive resetting the crawl screen, and suppressed addresses are not collected again', async () => {
      useSite(createMockSite())
      startCrawl(makeConfig())
      await waitFor(() => useCrawlStore.getState().status === 'completed')
      expect(useLeadsStore.getState().leads).toHaveLength(1)
      resetCrawlSession()
      expect(useLeadsStore.getState().leads).toHaveLength(1)
      expect(useMetricsStore.getState().metrics.uniqueLeads).toBe(1)

      const id = useLeadsStore.getState().leads[0]!.id
      useLeadsStore.getState().suppressLeads([id], 'asked to stop')
      expect(useLeadsStore.getState().leads).toHaveLength(0)
      startCrawl(makeConfig())
      await waitFor(() => useCrawlStore.getState().status === 'completed')
      expect(useLeadsStore.getState().leads).toHaveLength(0)
      expect(useLeadsStore.getState().totals.skippedSuppressed).toBeGreaterThan(0)
    })

    it('a failing rule never breaks the crawl', async () => {
      useRulesStore.getState().setRuleSet({ ...DEFAULT_RULE_SET, rules: [createRule({ id: 'bad', selector: 'div[' })] })
      useSite(createMockSite({ fixtures: false, routes: { '/': { body: '<a href="mailto:a@b.example">m</a>' }, '/robots.txt': { status: 404 } } }))
      startCrawl(makeConfig({ maxDepth: 0 }))
      await waitFor(() => useCrawlStore.getState().status === 'completed')
      expect(useCrawlStore.getState().stats?.succeeded).toBe(1)
      expect(useCrawlStore.getState().records).toHaveLength(1)
      expect(useCrawlStore.getState().records[0]?.diagnostics[0]?.error).toMatch(/not a valid CSS selector/)
    })
  })
})
