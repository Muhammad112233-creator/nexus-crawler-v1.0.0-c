import { isAbortError } from '@/crawler/deps'
import type { CrawlDeps, PageOutcome } from '@/crawler/types'

/**
 * One guarded HTTP GET. This is the only place the crawler touches the network.
 *
 * Safety properties (each covered by tests):
 * - credentials are never sent (credentials: 'omit', no Authorization or cookie headers)
 * - redirects are rejected, never followed (redirect: 'manual')
 * - the Referer header is never sent (referrerPolicy: 'no-referrer')
 * - the whole exchange, including reading the body, is bounded by a timeout
 * - the body is read as a stream and cancelled as soon as it exceeds the size limit
 * - the caller's AbortSignal cancels the request even while the body is still downloading
 * - the response is only decoded to text; nothing is rendered or executed
 */

export interface FetchOptions {
  maxBytes: number
  timeoutMs: number
  /** Keep the first `maxBytes` instead of failing when the body is larger. Used for robots.txt. */
  truncate: boolean
  /** Reject responses that are not HTML (a missing Content-Type is accepted). */
  requireHtml: boolean
  /** Aborts the request when the crawl is stopped. */
  signal: AbortSignal
}

export interface FetchOutcome {
  outcome: PageOutcome
  status: number | null
  contentType: string | null
  text: string | null
  bytes: number
  error?: string
  /** Parsed Retry-After header (seconds form), capped at 60 s. */
  retryAfterMs?: number
  durationMs: number
}

const HTML_TYPE = /^(text\/html|application\/xhtml\+xml)\b/i

function discardBody(response: Response): void {
  void response.body?.cancel().catch(() => undefined)
}

function decode(bytes: Uint8Array, contentType: string | null): string {
  const label = /charset=["']?([^;"'\s]+)/i.exec(contentType ?? '')?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(label).decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

function concat(chunks: Uint8Array[], total: number): Uint8Array {
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }
  return merged
}

async function readBody(
  response: Response,
  maxBytes: number,
  truncate: boolean,
): Promise<{ bytes: Uint8Array; overflow: boolean }> {
  if (!response.body) {
    const all = new Uint8Array(await response.arrayBuffer())
    if (all.length <= maxBytes) return { bytes: all, overflow: false }
    return { bytes: truncate ? all.subarray(0, maxBytes) : new Uint8Array(0), overflow: true }
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  let overflow = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    if (total + value.length > maxBytes) {
      overflow = true
      if (truncate) {
        chunks.push(value.subarray(0, maxBytes - total))
        total = maxBytes
      }
      await reader.cancel().catch(() => undefined)
      break
    }
    chunks.push(value)
    total += value.length
  }
  return { bytes: concat(chunks, total), overflow }
}

export async function fetchPage(
  fetchFn: CrawlDeps['fetch'],
  now: CrawlDeps['now'],
  url: string,
  options: FetchOptions,
): Promise<FetchOutcome> {
  const startedAt = now()
  const controller = new AbortController()
  let timedOut = false

  const onStop = () => controller.abort()
  if (options.signal.aborted) controller.abort()
  options.signal.addEventListener('abort', onStop, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, options.timeoutMs)

  const done = (partial: Omit<FetchOutcome, 'durationMs'>): FetchOutcome => ({
    ...partial,
    durationMs: Math.max(0, now() - startedAt),
  })

  try {
    const response = await fetchFn(url, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      mode: 'cors',
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1' },
    })

    const status = response.status
    const contentType = response.headers.get('content-type')

    if (response.type === 'opaqueredirect' || (status >= 300 && status < 400)) {
      discardBody(response)
      return done({
        outcome: 'redirect_blocked',
        status: status === 0 ? null : status,
        contentType,
        text: null,
        bytes: 0,
        error: 'The server answered with a redirect. Redirects are never followed.',
      })
    }

    if (!response.ok) {
      discardBody(response)
      const retryAfter = Number(response.headers.get('retry-after'))
      return done({
        outcome: 'http_error',
        status,
        contentType,
        text: null,
        bytes: 0,
        error: `HTTP ${status}`,
        ...(Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterMs: Math.min(retryAfter, 60) * 1000 } : {}),
      })
    }

    if (options.requireHtml && contentType !== null && !HTML_TYPE.test(contentType)) {
      discardBody(response)
      return done({
        outcome: 'unsupported_content',
        status,
        contentType,
        text: null,
        bytes: 0,
        error: `Not an HTML page (${contentType.split(';')[0]}).`,
      })
    }

    const declared = Number(response.headers.get('content-length'))
    if (!options.truncate && Number.isFinite(declared) && declared > options.maxBytes) {
      discardBody(response)
      return done({
        outcome: 'too_large',
        status,
        contentType,
        text: null,
        bytes: 0,
        error: `The server announced ${declared} bytes, over the ${options.maxBytes} byte limit.`,
      })
    }

    const { bytes, overflow } = await readBody(response, options.maxBytes, options.truncate)
    if (overflow && !options.truncate) {
      return done({
        outcome: 'too_large',
        status,
        contentType,
        text: null,
        bytes: bytes.length,
        error: `The response exceeded the ${options.maxBytes} byte limit and was cancelled.`,
      })
    }
    return done({ outcome: 'ok', status, contentType, text: decode(bytes, contentType), bytes: bytes.length })
  } catch (error) {
    if (timedOut) {
      return done({
        outcome: 'timeout',
        status: null,
        contentType: null,
        text: null,
        bytes: 0,
        error: `No complete response within ${options.timeoutMs} ms.`,
      })
    }
    if (options.signal.aborted || isAbortError(error)) {
      return done({ outcome: 'aborted', status: null, contentType: null, text: null, bytes: 0 })
    }
    const detail = error instanceof Error ? error.message : String(error)
    return done({
      outcome: 'network_or_cors',
      status: null,
      contentType: null,
      text: null,
      bytes: 0,
      error:
        `No response (${detail}). The site may be offline or refusing connections, or it does not allow this ` +
        'app to read it (CORS). Browsers do not say which.',
    })
  } finally {
    clearTimeout(timer)
    options.signal.removeEventListener('abort', onStop)
  }
}
