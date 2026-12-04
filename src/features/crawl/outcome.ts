import type { BadgeProps } from '@/components/ui/badge'
import type { CrawlActivity, PageOutcome, PageResult } from '@/crawler/types'

type Variant = NonNullable<BadgeProps['variant']>

const OUTCOMES: Record<PageOutcome, { label: string; variant: Variant }> = {
  ok: { label: 'Fetched', variant: 'success' },
  http_error: { label: 'HTTP error', variant: 'destructive' },
  timeout: { label: 'Timed out', variant: 'destructive' },
  network_or_cors: { label: 'No response (network or CORS)', variant: 'destructive' },
  redirect_blocked: { label: 'Redirect not followed', variant: 'warning' },
  too_large: { label: 'Too large', variant: 'warning' },
  unsupported_content: { label: 'Not HTML', variant: 'muted' },
  robots_disallowed: { label: 'Blocked by robots.txt', variant: 'muted' },
  aborted: { label: 'Cancelled', variant: 'muted' },
  parse_error: { label: 'Parse error', variant: 'destructive' },
}

export function describeOutcome(outcome: PageOutcome): { label: string; variant: Variant } {
  return OUTCOMES[outcome]
}

/** "200 Fetched", "404 HTTP error", "Timed out" – the status code when there is one. */
export function describeResult(result: Pick<PageResult, 'outcome' | 'status'>): string {
  const { label } = OUTCOMES[result.outcome]
  return result.status !== null ? `${result.status} ${label}` : label
}

export const ACTIVITY_LABELS: Record<CrawlActivity, string> = {
  idle: 'Getting ready',
  'checking-robots': 'Reading robots.txt',
  fetching: 'Fetching a page',
  waiting: 'Waiting to stay within the rate limit',
  paused: 'Paused',
  finished: 'Finished',
}
