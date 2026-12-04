import { CrawlEngine } from '@/crawler/engine'
import type { CrawlConfig } from '@/crawler/types'
import { createHarness, fetchedPaths, pathsOf, tick } from '@/test/crawl-helpers'
import { createMockSite, type RouteSpec } from '@/test/mock-site'

const ORIGIN = 'http://localhost:4400'

/** A tiny site where "/" links to the given paths. */
function hub(paths: string[], extra: Record<string, RouteSpec> = {}) {
  const links = paths.map((path) => `<a href="${path}">${path}</a>`).join('')
  const pages = Object.fromEntries(paths.map((path) => [path, { body: `<title>${path}</title>` } as RouteSpec]))
  return createMockSite({
    fixtures: false,
    routes: { '/': { body: `<title>Hub</title>${links}` }, '/robots.txt': { status: 404 }, ...pages, ...extra },
  })
}

describe('crawling the fixture site', () => {
  it('visits exactly the expected pages at depth 2 and respects robots.txt', async () => {
    const h = createHarness()
    const summary = await h.run()

    expect(summary.status).toBe('completed')
    expect(fetchedPaths(h)).toEqual(
      [
        '/', '/about.html', '/contact.html', '/malicious.html', '/nofollow.html', '/private/public-note.html',
        '/products/?a=1&b=2', '/products/item-1.html', '/products/item-2.html?a=1&b=2', '/safe.html',
        '/team/', '/team/alice.html', '/team/bob.html',
      ].sort(),
    )
    expect(summary.stats.processed).toBe(13)
    expect(summary.stats.succeeded).toBe(13)
    expect(summary.stats.failed).toBe(0)
    expect(summary.stats.skipped).toBe(1)
    expect(summary.stats.discovered).toBe(summary.stats.processed + summary.stats.skipped)
    expect(summary.stats.statusCounts).toEqual({ '200': 13 })
    expect(summary.stats.queueSize).toBe(0)
  })

  it('never fetches robots-disallowed pages, but reports them', async () => {
    const h = createHarness()
    await h.run()
    expect(pathsOf(h.site.pageCalls())).not.toContain('/private/secret.html')
    const skipped = h.pages.find((page) => page.url.endsWith('/private/secret.html'))
    expect(skipped?.outcome).toBe('robots_disallowed')
    expect(skipped?.attempts).toBe(0)
    expect(h.pages.find((page) => page.url.endsWith('/private/public-note.html'))?.outcome).toBe('ok')
  })

  it('fetches robots.txt exactly once per origin and does not count it as a page', async () => {
    const h = createHarness()
    await h.run()
    expect(h.site.calls.filter((call) => call.url.endsWith('/robots.txt'))).toHaveLength(1)
    expect(h.site.calls[0]?.url).toBe(`${ORIGIN}/robots.txt`)
  })

  it('removes tracking parameters and fragments so duplicates are fetched once', async () => {
    const h = createHarness()
    await h.run()
    const calls = pathsOf(h.site.pageCalls())
    expect(calls.filter((path) => path.startsWith('/products/?'))).toEqual(['/products/?a=1&b=2'])
    expect(calls.filter((path) => path === '/about.html')).toHaveLength(1)
    expect(new Set(calls).size).toBe(calls.length)
  })

  it('does not follow rel=nofollow links or links on meta-nofollow pages', async () => {
    const h = createHarness({ maxDepth: 5 })
    await h.run()
    const calls = pathsOf(h.site.pageCalls())
    expect(calls).not.toContain('/hidden-by-rel.html')
    expect(calls).not.toContain('/hidden-by-nofollow.html')
    expect(h.logs.some((log) => log.message.includes('meta robots'))).toBe(true)
  })

  it('skips non-HTML file links and external, mailto and javascript links', async () => {
    const h = createHarness()
    await h.run()
    const urls = h.site.calls.map((call) => call.url)
    expect(urls.some((url) => url.endsWith('.pdf'))).toBe(false)
    expect(urls.every((url) => url.startsWith(ORIGIN))).toBe(true)
  })

  it('goes deeper when maxDepth allows it', async () => {
    const shallow = createHarness({ maxDepth: 2 })
    const deep = createHarness({ maxDepth: 4 })
    await shallow.run()
    await deep.run()
    expect(pathsOf(deep.site.pageCalls())).toEqual(expect.arrayContaining(['/careers/', '/careers/apply.html']))
    expect(pathsOf(shallow.site.pageCalls())).not.toContain('/careers/')
  })

  it('crawls only the seeds at depth 0', async () => {
    const h = createHarness({ maxDepth: 0 })
    const summary = await h.run()
    expect(fetchedPaths(h)).toEqual(['/'])
    expect(summary.stats.discovered).toBe(1)
  })

  it('treats the fixture as inert data: no script runs and <base> does not redirect crawling', async () => {
    const h = createHarness()
    await h.run()
    expect((globalThis as Record<string, unknown>).__fixturePwned).toBeUndefined()
    expect((window as unknown as Record<string, unknown>).__fixturePwned).toBeUndefined()
    expect(h.site.calls.some((call) => call.url.includes('evil.example'))).toBe(false)
    // The link to /safe.html resolves against the real page URL, not the hostile <base>.
    expect(pathsOf(h.site.pageCalls())).toContain('/safe.html')
  })
})

describe('request safety', () => {
  it('sends no credentials, follows no redirects and leaks no referrer', async () => {
    const h = createHarness({ maxDepth: 1 })
    await h.run()
    for (const call of h.site.calls) {
      expect(call.init.credentials).toBe('omit')
      expect(call.init.redirect).toBe('manual')
      expect(call.init.referrerPolicy).toBe('no-referrer')
      expect(call.init.method).toBe('GET')
      const headers = new Headers(call.init.headers)
      expect(headers.has('authorization')).toBe(false)
      expect(headers.has('cookie')).toBe(false)
    }
  })

  it('rejects redirects instead of following them', async () => {
    const site = hub(['/moved'], {
      '/moved': { status: 302, headers: { location: 'http://localhost:4400/elsewhere' } },
      '/elsewhere': { body: 'should never be requested' },
    })
    const h = createHarness({}, { site })
    await h.run()
    expect(h.pages.find((page) => page.url.endsWith('/moved'))?.outcome).toBe('redirect_blocked')
    expect(pathsOf(site.pageCalls())).not.toContain('/elsewhere')
  })

  it('rejects an opaque redirect response', async () => {
    const site = hub([])
    const h = createHarness({}, {
      site,
      fetchWrapper: (inner) => async (url, init) => {
        if (url.endsWith('/robots.txt')) return inner(url, init)
        const response = await inner(url, init)
        Object.defineProperty(response, 'type', { value: 'opaqueredirect' })
        return response
      },
    })
    await h.run()
    expect(h.pages[0]?.outcome).toBe('redirect_blocked')
  })

  it('refuses origins that were not allowed, even when a page links to them', async () => {
    const site = createMockSite({
      origins: [ORIGIN, 'http://localhost:4401'],
      fixtures: false,
      routes: {
        '/': { body: '<a href="http://localhost:4401/other">other</a><a href="/mine">mine</a>' },
        '/mine': { body: 'ok' },
        '/robots.txt': { status: 404 },
      },
    })
    const blocked = createHarness({}, { site })
    await blocked.run()
    expect(site.calls.some((call) => call.url.startsWith('http://localhost:4401'))).toBe(false)

    const site2 = createMockSite({
      origins: [ORIGIN, 'http://localhost:4401'],
      fixtures: false,
      routes: { '/': { body: '<a href="http://localhost:4401/other">other</a>' }, '/other': { body: 'x' }, '/robots.txt': { status: 404 } },
    })
    const allowed = createHarness({ additionalOrigins: ['http://localhost:4401'] }, { site: site2 })
    await allowed.run()
    expect(site2.calls.some((call) => call.url === 'http://localhost:4401/other')).toBe(true)
    expect(site2.calls.some((call) => call.url === 'http://localhost:4401/robots.txt')).toBe(true)
  })

  it('classifies non-HTML responses as unsupported', async () => {
    const site = hub(['/data'], { '/data': { body: '{"a":1}', contentType: 'application/json' } })
    const h = createHarness({}, { site })
    await h.run()
    expect(h.pages.find((page) => page.url.endsWith('/data'))?.outcome).toBe('unsupported_content')
  })

  it('accepts a page that has no Content-Type', async () => {
    const site = hub(['/bare'], { '/bare': { body: '<title>Bare</title>', contentType: null } })
    const h = createHarness({}, { site })
    await h.run()
    const page = h.pages.find((result) => result.url.endsWith('/bare'))
    expect(page?.outcome).toBe('ok')
    expect(page?.title).toBe('Bare')
  })

  it('cancels a response that grows past the size limit', async () => {
    const site = hub(['/big'], { '/big': { streamBytes: 50_000 } })
    const h = createHarness({ maxResponseBytes: 2048 }, { site })
    await h.run()
    const page = h.pages.find((result) => result.url.endsWith('/big'))
    expect(page?.outcome).toBe('too_large')
    expect(site.cancelledBodies()).toBe(1)
  })

  it('rejects an announced size over the limit without reading the body', async () => {
    const site = hub(['/huge'], { '/huge': { body: 'x', headers: { 'content-length': '99999999' } } })
    const h = createHarness({ maxResponseBytes: 2048 }, { site })
    await h.run()
    expect(h.pages.find((result) => result.url.endsWith('/huge'))?.outcome).toBe('too_large')
  })

  it('times out a request that never answers', async () => {
    const site = hub(['/slow'], { '/slow': { hang: true } })
    const h = createHarness({ timeoutMs: 40 }, { site })
    const summary = await h.run()
    expect(h.pages.find((result) => result.url.endsWith('/slow'))?.outcome).toBe('timeout')
    expect(summary.stats.statusCounts.timeout).toBe(1)
  })

  it('times out a body that stalls while downloading', async () => {
    const site = hub(['/trickle'], { '/trickle': { delayMs: 500, body: 'late' } })
    const h = createHarness({ timeoutMs: 40 }, { site })
    await h.run()
    expect(h.pages.find((result) => result.url.endsWith('/trickle'))?.outcome).toBe('timeout')
  })

  it('reports network and CORS failures without claiming which one it was', async () => {
    const site = hub(['/down'], { '/down': { networkError: true } })
    const h = createHarness({}, { site })
    await h.run()
    const page = h.pages.find((result) => result.url.endsWith('/down'))
    expect(page?.outcome).toBe('network_or_cors')
    expect(page?.error).toMatch(/CORS/)
    expect(page?.error).toMatch(/do not say which/)
  })

  it('records 404 as an HTTP error and does not retry it', async () => {
    const site = hub(['/missing'], { '/missing': { status: 404 } })
    const h = createHarness({ maxRetries: 3 }, { site })
    await h.run()
    const page = h.pages.find((result) => result.url.endsWith('/missing'))
    expect(page).toMatchObject({ outcome: 'http_error', status: 404, attempts: 1 })
    expect(site.pageCalls().filter((url) => url.endsWith('/missing'))).toHaveLength(1)
  })

  it('survives malformed HTML', async () => {
    const site = hub(['/broken'], { '/broken': { body: '<div><a href="/x"<p>><<<title>unclosed' } })
    const h = createHarness({}, { site })
    const summary = await h.run()
    expect(summary.status).toBe('completed')
    expect(h.pages.find((result) => result.url.endsWith('/broken'))?.outcome).toBe('ok')
  })
})

describe('limits', () => {
  it('never requests more than maxPages pages and accounts for everything else', async () => {
    const h = createHarness({ maxPages: 4 })
    const summary = await h.run()
    expect(h.site.pageCalls()).toHaveLength(4)
    expect(summary.stats.processed).toBe(4)
    expect(summary.stats.discovered).toBe(summary.stats.processed + summary.stats.skipped)
    expect(h.logs.some((log) => log.message.includes('page limit'))).toBe(true)
  })

  it('holds the page limit with parallel requests too', async () => {
    const paths = Array.from({ length: 20 }, (_, i) => `/p${i}`)
    const site = hub(paths)
    const h = createHarness({ maxPages: 5, concurrencyPerOrigin: 4 }, { site })
    await h.run()
    expect(site.pageCalls()).toHaveLength(5)
  })

  it('does not count robots-skipped pages against the page limit', async () => {
    const site = createMockSite({
      fixtures: false,
      routes: {
        '/': { body: '<a href="/private/a">a</a><a href="/private/b">b</a><a href="/ok1">1</a><a href="/ok2">2</a>' },
        '/ok1': { body: 'one' },
        '/ok2': { body: 'two' },
        '/robots.txt': { body: 'User-agent: *\nDisallow: /private/' },
      },
    })
    const h = createHarness({ maxPages: 3 }, { site })
    await h.run()
    expect(fetchedPaths(h)).toEqual(['/', '/ok1', '/ok2'])
  })

  it('drops links beyond maxQueueSize and says so once', async () => {
    const site = hub(Array.from({ length: 30 }, (_, i) => `/q${i}`))
    const h = createHarness({ maxQueueSize: 5, maxDepth: 1 }, { site })
    const summary = await h.run()
    expect(summary.stats.discovered).toBe(1 + 5)
    expect(h.logs.filter((log) => log.message.includes('queue is full'))).toHaveLength(1)
  })
})

describe('rate limiting and concurrency', () => {
  it('spaces requests to one origin by at least the configured delay', async () => {
    const h = createHarness({ requestDelayMs: 500, maxDepth: 1 })
    await h.run()
    const times = h.requestTimes.map((entry) => entry.at)
    expect(times.length).toBeGreaterThan(5)
    for (let index = 1; index < times.length; index += 1) {
      expect((times[index] ?? 0) - (times[index - 1] ?? 0)).toBeGreaterThanOrEqual(500)
    }
  })

  it('honours a robots.txt Crawl-delay that is longer than the configured delay', async () => {
    const site = createMockSite({
      fixtures: false,
      routes: {
        '/': { body: '<a href="/a">a</a><a href="/b">b</a>' },
        '/robots.txt': { body: 'User-agent: *\nCrawl-delay: 3' },
      },
    })
    const h = createHarness({ requestDelayMs: 100 }, { site })
    await h.run()
    const pageTimes = h.requestTimes.filter((entry) => !entry.url.endsWith('/robots.txt')).map((entry) => entry.at)
    expect((pageTimes[1] ?? 0) - (pageTimes[0] ?? 0)).toBeGreaterThanOrEqual(3000)
  })

  it('uses one request at a time per origin by default', async () => {
    const site = hub(Array.from({ length: 10 }, (_, i) => `/s${i}`))
    const h = createHarness({}, { site })
    await h.run()
    expect(site.maxConcurrent(ORIGIN)).toBe(1)
  })

  it('allows parallel requests up to the per-origin limit and no more', async () => {
    const site = hub(Array.from({ length: 12 }, (_, i) => `/c${i}`), {})
    const h = createHarness({ concurrencyPerOrigin: 3 }, { site })
    await h.run()
    expect(site.maxConcurrent(ORIGIN)).toBeGreaterThan(1)
    expect(site.maxConcurrent(ORIGIN)).toBeLessThanOrEqual(3)
  })
})

describe('robots.txt edge cases', () => {
  it('treats an unreadable robots.txt (HTTP 500) as disallow-all', async () => {
    const site = createMockSite({ fixtures: false, routes: { '/': { body: 'x' }, '/robots.txt': { status: 500 } } })
    const h = createHarness({}, { site })
    const summary = await h.run()
    expect(site.pageCalls()).toHaveLength(0)
    expect(summary.stats.skipped).toBe(1)
    expect(h.pages[0]?.error).toMatch(/could not be read/)
  })

  it('treats a robots.txt that cannot be fetched at all as disallow-all', async () => {
    const site = createMockSite({ fixtures: false, routes: { '/': { body: 'x' }, '/robots.txt': { networkError: true } } })
    const h = createHarness({}, { site })
    await h.run()
    expect(site.pageCalls()).toHaveLength(0)
  })

  it('allows everything when robots.txt is a 404', async () => {
    const h = createHarness({ maxDepth: 0 }, { site: hub([]) })
    const summary = await h.run()
    expect(summary.stats.succeeded).toBe(1)
  })

  it('does not request robots.txt when the owner disabled the check, and warns', async () => {
    const h = createHarness({ respectRobots: false })
    await h.run()
    expect(h.site.calls.some((call) => call.url.endsWith('/robots.txt'))).toBe(false)
    expect(pathsOf(h.site.pageCalls())).toContain('/private/secret.html')
    expect(h.logs.some((log) => log.level === 'warning' && log.message.includes('NOT being checked'))).toBe(true)
  })
})

describe('retries and origin health', () => {
  it('retries a transient 503 and succeeds', async () => {
    let remaining = 2
    const site = hub(['/flaky'], { '/flaky': { body: '<title>Recovered</title>' } })
    const h = createHarness({ maxRetries: 3 }, {
      site,
      fetchWrapper: (inner) => async (url, init) => {
        if (url.endsWith('/flaky') && remaining > 0) {
          remaining -= 1
          return new Response('busy', { status: 503, headers: { 'content-type': 'text/html' } })
        }
        return inner(url, init)
      },
    })
    await h.run()
    expect(h.pages.find((page) => page.url.endsWith('/flaky'))).toMatchObject({ outcome: 'ok', attempts: 3, title: 'Recovered' })
  })

  it('gives up after maxRetries and reports the attempts', async () => {
    const site = hub(['/dead'], { '/dead': { status: 503 } })
    const h = createHarness({ maxRetries: 2 }, { site })
    await h.run()
    expect(h.pages.find((page) => page.url.endsWith('/dead'))).toMatchObject({ outcome: 'http_error', status: 503, attempts: 3 })
    expect(site.pageCalls().filter((url) => url.endsWith('/dead'))).toHaveLength(3)
  })

  it('waits for Retry-After before retrying', async () => {
    let first = true
    const seen: number[] = []
    const site = hub(['/limited'], { '/limited': { body: 'ok' } })
    const h = createHarness({ maxRetries: 1 }, {
      site,
      fetchWrapper: (inner) => async (url, init) => {
        if (url.endsWith('/limited')) seen.push(h.clock.now())
        if (url.endsWith('/limited') && first) {
          first = false
          return new Response('slow down', { status: 429, headers: { 'retry-after': '7', 'content-type': 'text/html' } })
        }
        return inner(url, init)
      },
    })
    await h.run()
    expect(seen).toHaveLength(2)
    expect((seen[1] ?? 0) - (seen[0] ?? 0)).toBeGreaterThanOrEqual(7000)
  })

  it('halts an origin after repeated failures and skips what is still queued', async () => {
    const paths = Array.from({ length: 12 }, (_, i) => `/f${i}`)
    const failing = Object.fromEntries(paths.map((path) => [path, { status: 500 }]))
    const site = hub(paths, failing)
    const h = createHarness({}, { site })
    const summary = await h.run()
    expect(summary.stats.haltedOrigins[ORIGIN]).toMatch(/in a row failed/)
    expect(site.pageCalls().filter((url) => /\/f\d+$/.test(url))).toHaveLength(5)
    expect(summary.stats.skipped).toBe(7)
    expect(summary.status).toBe('completed')
    expect(summary.stats.discovered).toBe(summary.stats.processed + summary.stats.skipped)
  })

  it('does not count 404s as an unhealthy origin', async () => {
    const paths = Array.from({ length: 10 }, (_, i) => `/gone${i}`)
    const site = hub(paths, Object.fromEntries(paths.map((path) => [path, { status: 404 }])))
    const h = createHarness({}, { site })
    const summary = await h.run()
    expect(summary.stats.haltedOrigins).toEqual({})
    expect(summary.stats.failed).toBe(10)
  })
})

describe('extraction hook', () => {
  it('passes each fetched page with an inert document to onPage', async () => {
    const seen: Array<{ url: string; title: string; depth: number }> = []
    const h = createHarness({ maxDepth: 0 }, {
      onPage: ({ url, doc, depth, status }) => {
        expect(status).toBe(200)
        seen.push({ url, title: doc.title, depth })
      },
    })
    await h.run()
    expect(seen).toHaveLength(1)
    expect(seen[0]?.url).toBe(`${ORIGIN}/`)
    expect(seen[0]?.title.length).toBeGreaterThan(0)
  })

  it('logs a hook failure but still counts the page as fetched', async () => {
    const h = createHarness({ maxDepth: 0 }, {
      onPage: () => {
        throw new Error('rule exploded')
      },
    })
    const summary = await h.run()
    expect(summary.stats.succeeded).toBe(1)
    expect(h.logs.some((log) => log.level === 'warning' && log.message.includes('rule exploded'))).toBe(true)
  })
})

describe('pause, resume, stop and clear', () => {
  const many = () => hub(Array.from({ length: 8 }, (_, i) => `/n${i}`))

  it('stops dispatching while paused and continues after resume', async () => {
    const site = many()
    const h = createHarness({}, { site })
    let paused = false
    h.engine.subscribe((event) => {
      if (event.type === 'page' && !paused) {
        paused = true
        h.engine.pause()
      }
    })
    const done = h.run()
    await tick()
    expect(h.engine.getStatus()).toBe('paused')
    const callsWhilePaused = site.calls.length
    await tick()
    expect(site.calls.length).toBe(callsWhilePaused)
    expect(h.engine.getStats().activity).toBe('paused')

    h.engine.resume()
    const summary = await done
    expect(summary.status).toBe('completed')
    expect(summary.stats.succeeded).toBe(9)
  })

  it('stop aborts in-flight work, keeps the queue and ends as stopped', async () => {
    const site = hub(['/a', '/b', '/c'], { '/a': { hang: true } })
    const h = createHarness({ timeoutMs: 60_000 }, { site })
    const done = h.run()
    await tick()
    expect(h.engine.getStats().inflight).toBe(1)
    h.engine.stop()
    const summary = await done
    expect(summary.status).toBe('stopped')
    expect(summary.stats.inflight).toBe(0)
    const snapshot = h.engine.snapshot()
    expect(snapshot.queue.map((item) => item.url.replace(ORIGIN, ''))).toEqual(['/a', '/b', '/c'])
  })

  it('stop works while paused', async () => {
    const h = createHarness({}, { site: many() })
    h.engine.subscribe((event) => {
      if (event.type === 'page') h.engine.pause()
    })
    const done = h.run()
    await tick()
    h.engine.stop()
    expect((await done).status).toBe('stopped')
  })

  it('a stopped crawl can be resumed from its snapshot without repeating finished pages', async () => {
    const site = many()
    const first = createHarness({}, { site })
    first.engine.subscribe((event) => {
      if (event.type === 'page' && first.pages.length === 3) first.engine.stop()
    })
    await first.run()
    const snapshot = first.engine.snapshot()
    expect(snapshot.counters.processed).toBeGreaterThanOrEqual(3)
    const alreadyFetched = new Set(first.pages.map((page) => page.url))

    const second = createHarness({}, { site: createMockSite({ fixtures: false, routes: { '/': { body: 'x' } } }) })
    const resumed = new CrawlEngine(
      snapshot.config,
      { fetch: site.fetch, now: second.clock.now, sleep: second.clock.sleep },
      snapshot,
    )
    const fetchedAgain: string[] = []
    resumed.subscribe((event) => {
      if (event.type === 'page') fetchedAgain.push(event.result.url)
    })
    const summary = await resumed.start()
    expect(summary.status).toBe('completed')
    expect(summary.stats.succeeded).toBe(9)
    expect(fetchedAgain.some((url) => alreadyFetched.has(url))).toBe(false)
  })

  it('clearQueue drops waiting URLs and lets the crawl finish', async () => {
    const h = createHarness({}, { site: many() })
    let cleared = 0
    h.engine.subscribe((event) => {
      if (event.type === 'page' && cleared === 0) cleared = h.engine.clearQueue()
    })
    const summary = await h.run()
    expect(cleared).toBe(8)
    expect(summary.status).toBe('completed')
    expect(summary.stats.processed).toBe(1)
    expect(summary.stats.skipped).toBe(8)
  })

  it('ignores pause, resume, stop and clear when they do not apply', async () => {
    const h = createHarness({ maxDepth: 0 }, { site: hub([]) })
    h.engine.pause()
    h.engine.resume()
    h.engine.stop()
    expect(h.engine.clearQueue()).toBe(0)
    expect(h.engine.getStatus()).toBe('idle')
    await h.run()
    h.engine.pause()
    expect(h.engine.getStatus()).toBe('completed')
  })

  it('returns the same promise when started twice', async () => {
    const h = createHarness({ maxDepth: 0 }, { site: hub([]) })
    expect(h.engine.start()).toBe(h.engine.start())
    await h.engine.start()
  })
})

describe('events and statistics', () => {
  it('emits running first and a terminal status last', async () => {
    const h = createHarness({ maxDepth: 0 })
    await h.run()
    const statuses = h.events.filter((event) => event.type === 'status').map((event) => (event.type === 'status' ? event.status : ''))
    expect(statuses[0]).toBe('running')
    expect(statuses.at(-1)).toBe('completed')
  })

  it('measures duration on the injected clock and excludes paused time', async () => {
    const h = createHarness({ requestDelayMs: 1000, maxDepth: 1 })
    const summary = await h.run()
    expect(summary.stats.durationMs).toBeGreaterThan(5000)
  })

  it('counts bytes and groups statuses', async () => {
    const h = createHarness({ maxDepth: 0 })
    const summary = await h.run()
    expect(summary.stats.bytes).toBeGreaterThan(0)
    expect(summary.stats.statusCounts).toEqual({ '200': 1 })
  })

  it('a faulty listener cannot break the crawl', async () => {
    const h = createHarness({ maxDepth: 0 })
    h.engine.subscribe(() => {
      throw new Error('listener bug')
    })
    expect((await h.run()).status).toBe('completed')
  })

  it('unsubscribing stops delivery', async () => {
    const h = createHarness({ maxDepth: 0 })
    let count = 0
    const off = h.engine.subscribe(() => {
      count += 1
    })
    off()
    await h.run()
    expect(count).toBe(0)
  })
})

describe('seeds', () => {
  it('crawls several seeds, including on different allowed origins', async () => {
    const site = createMockSite({
      origins: [ORIGIN, 'http://localhost:4401'],
      fixtures: false,
      routes: { '/': { body: 'one' }, '/robots.txt': { status: 404 } },
    })
    const overrides: Partial<CrawlConfig> = { seedUrls: [`${ORIGIN}/`, 'http://localhost:4401/'] }
    const h = createHarness(overrides, { site })
    const summary = await h.run()
    expect(summary.stats.succeeded).toBe(2)
    expect(site.calls.filter((call) => call.url.endsWith('/robots.txt'))).toHaveLength(2)
  })
})

describe('discovery tree (foundOn)', () => {
  it('records the page each page was first found on, and null for seeds', async () => {
    const site = createMockSite({
      fixtures: false,
      routes: {
        '/': { body: '<a href="/a">a</a><a href="/b">b</a>' },
        '/a': { body: '<a href="/a1">a1</a><a href="/b">b again</a>' },
        '/b': { body: 'b' },
        '/a1': { body: 'a1' },
        '/robots.txt': { status: 404 },
      },
    })
    const h = createHarness({}, { site })
    await h.run()
    const found = Object.fromEntries(h.pages.map((page) => [page.url.replace(ORIGIN, '') || '/', page.foundOn?.replace(ORIGIN, '') ?? null]))
    expect(found).toEqual({ '/': null, '/a': '/', '/b': '/', '/a1': '/a' })
  })
})
