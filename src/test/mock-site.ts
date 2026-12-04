import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

/**
 * In-memory fake web server for tests. It serves the HTML files in /fixtures/site and lets a
 * test override or add routes. No real network is ever used.
 */

export interface RouteSpec {
  status?: number
  headers?: Record<string, string>
  body?: string
  /** Pass null to send no Content-Type header at all. */
  contentType?: string | null
  /** Respond after this many real milliseconds. */
  delayMs?: number
  /** Never respond. Rejects with an AbortError when the request's signal aborts. */
  hang?: boolean
  /** Reject like a network or CORS failure. */
  networkError?: boolean
  /** Stream this many bytes without a Content-Length header, in 1 KiB chunks. */
  streamBytes?: number
}

export interface RecordedCall {
  url: string
  init: RequestInit
}

export interface MockSite {
  fetch: (input: string, init: RequestInit) => Promise<Response>
  calls: RecordedCall[]
  /** Page URLs requested, excluding robots.txt. */
  pageCalls: () => string[]
  /** Highest number of requests in flight at the same time (per origin). */
  maxConcurrent: (origin?: string) => number
  /** Number of response bodies that were cancelled before being fully read. */
  cancelledBodies: () => number
  setRoute: (pathWithQuery: string, spec: RouteSpec | null) => void
}

interface SiteOptions {
  /** Origins that answer. Any other origin fails like a CORS-blocked request. */
  origins?: string[]
  routes?: Record<string, RouteSpec>
  /** Set false to leave out the fixture files and serve only `routes`. */
  fixtures?: boolean
}

const FIXTURE_DIR = resolve(process.cwd(), 'fixtures', 'site')
const HTML = 'text/html; charset=utf-8'

function walk(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const full = join(directory, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

let cachedFiles: Map<string, RouteSpec> | null = null

function loadFixtureRoutes(): Map<string, RouteSpec> {
  if (cachedFiles) return cachedFiles
  const routes = new Map<string, RouteSpec>()
  for (const file of walk(FIXTURE_DIR)) {
    const path = `/${relative(FIXTURE_DIR, file).split('\\').join('/')}`
    const body = readFileSync(file, 'utf8')
    const spec: RouteSpec = { body, contentType: path.endsWith('.txt') ? 'text/plain; charset=utf-8' : HTML }
    routes.set(path, spec)
    if (path.endsWith('/index.html')) routes.set(path.slice(0, -'index.html'.length), spec)
    if (path === '/index.html') routes.set('/', spec)
  }
  routes.set('/files/brochure.pdf', { body: '%PDF-1.4 fake', contentType: 'application/pdf' })
  cachedFiles = routes
  return routes
}

function abortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError')
}

function streamOf(totalBytes: number, onCancel: () => void): ReadableStream<Uint8Array> {
  let sent = 0
  const chunk = new Uint8Array(1024).fill(97)
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) {
        controller.close()
        return
      }
      const size = Math.min(chunk.length, totalBytes - sent)
      controller.enqueue(chunk.subarray(0, size))
      sent += size
    },
    cancel() {
      onCancel()
    },
  })
}

export function createMockSite(options: SiteOptions = {}): MockSite {
  const origins = options.origins ?? ['http://localhost:4400']
  const routes = new Map<string, RouteSpec>(options.fixtures === false ? [] : loadFixtureRoutes())
  for (const [path, spec] of Object.entries(options.routes ?? {})) routes.set(path, spec)

  const calls: RecordedCall[] = []
  const active = new Map<string, number>()
  const peak = new Map<string, number>()
  let cancelled = 0

  function respond(spec: RouteSpec): Response {
    const headers = new Headers(spec.headers)
    if (spec.contentType !== null && !headers.has('content-type')) headers.set('content-type', spec.contentType ?? HTML)
    const body =
      spec.streamBytes !== undefined
        ? streamOf(spec.streamBytes, () => {
            cancelled += 1
          })
        : new TextEncoder().encode(spec.body ?? '') // bytes, so Response adds no default Content-Type
    return new Response(body, { status: spec.status ?? 200, headers })
  }

  async function mockFetch(input: string, init: RequestInit): Promise<Response> {
    calls.push({ url: input, init })
    const url = new URL(input)
    const signal = init.signal ?? undefined
    if (signal?.aborted) throw abortError()
    if (!origins.includes(url.origin)) throw new TypeError('Failed to fetch')

    const spec = routes.get(`${url.pathname}${url.search}`) ?? routes.get(url.pathname) ?? { status: 404, body: 'Not found' }
    if (spec.networkError) throw new TypeError('Failed to fetch')

    const now = (active.get(url.origin) ?? 0) + 1
    active.set(url.origin, now)
    peak.set(url.origin, Math.max(peak.get(url.origin) ?? 0, now))
    try {
      if (spec.hang) {
        await new Promise<never>((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(abortError()), { once: true })
        })
      }
      if (spec.delayMs) {
        await new Promise<void>((resolveDelay, reject) => {
          const timer = setTimeout(resolveDelay, spec.delayMs)
          signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              reject(abortError())
            },
            { once: true },
          )
        })
      } else {
        // Yield once so concurrency is observable like a real network call.
        await Promise.resolve()
      }
      return respond(spec)
    } finally {
      active.set(url.origin, (active.get(url.origin) ?? 1) - 1)
    }
  }

  return {
    fetch: mockFetch,
    calls,
    pageCalls: () => calls.map((call) => call.url).filter((url) => !url.endsWith('/robots.txt')),
    maxConcurrent: (origin) =>
      origin === undefined ? Math.max(0, ...peak.values()) : (peak.get(origin) ?? 0),
    cancelledBodies: () => cancelled,
    setRoute(pathWithQuery, spec) {
      if (spec === null) routes.delete(pathWithQuery)
      else routes.set(pathWithQuery, spec)
    },
  }
}
