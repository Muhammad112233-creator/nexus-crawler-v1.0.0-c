/**
 * Content-Security-Policy for the production build.
 *
 * NEXUS CRAWLER fetches pages the user chose to crawl, so `connect-src` must allow
 * http(s) origins. Everything else is locked down: no inline or eval'd scripts, no
 * plugins, no frames, no form posts. Fetched HTML is only ever parsed with DOMParser
 * (inert) and is never injected into the document.
 *
 * `style-src 'unsafe-inline'` is required because Framer Motion and Recharts write
 * inline style attributes at runtime.
 */
export interface CspOptions {
  /** Override the connect-src sources, e.g. to restrict crawling to explicit origins. */
  connectSrc?: readonly string[]
}

export function buildCsp(options: CspOptions = {}): string {
  const connectSrc = options.connectSrc ?? ["'self'", 'http:', 'https:']
  const directives: Record<string, readonly string[]> = {
    'default-src': ["'none'"],
    'script-src': ["'self'"],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': connectSrc,
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'none'"],
    'frame-src': ["'none'"],
  }
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ')
}
