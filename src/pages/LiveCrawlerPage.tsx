import { Link } from 'react-router-dom'
import {
  Compass,
  CircleCheck,
  CircleX,
  Database,
  Layers,
  Pause,
  Play,
  Radar,
  Rocket,
  SkipForward,
  Square,
  Timer,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { EmptyState } from '@/components/layout/empty-state'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { clearCrawlQueue, pauseCrawl, resetCrawlSession, resumeCrawl, resumeStoppedCrawl, stopCrawl } from '@/crawler/session'
import { CrawlStatusBadge } from '@/features/dashboard/crawl-status-badge'
import { MetricCard } from '@/features/dashboard/metric-card'
import { CrawlLog } from '@/features/crawl/crawl-log'
import { ResultsTable } from '@/features/crawl/results-table'
import { RecordsTable } from '@/features/extraction/records-table'
import { ACTIVITY_LABELS } from '@/features/crawl/outcome'
import { formatBytes, formatDuration, formatNumber } from '@/lib/format'
import { useCrawlStore } from '@/store/crawl-store'

export default function LiveCrawlerPage() {
  const status = useCrawlStore((state) => state.status)
  const stats = useCrawlStore((state) => state.stats)
  const config = useCrawlStore((state) => state.config)
  const canResume = useCrawlStore((state) => state.canResume)
  const pages = useCrawlStore((state) => state.pages)
  const logs = useCrawlStore((state) => state.logs)
  const records = useCrawlStore((state) => state.records)

  const running = status === 'running'
  const paused = status === 'paused'
  const active = running || paused
  const finished = status === 'completed' || status === 'stopped' || status === 'failed'

  if (status === 'idle' || stats === null) {
    return (
      <PageContainer>
        <PageHeader title="Live Crawler" description="Watch a crawl as it happens and control it." badges={<CrawlStatusBadge status="idle" />} />
        <Card variant="glass">
          <EmptyState
            icon={Radar}
            title="No crawl is running"
            description="Start a crawl to see requests, results and the log here. Nothing is shown until real requests are made."
          >
            <Button asChild>
              <Link to="/new-crawl">
                <Rocket aria-hidden="true" /> New crawl
              </Link>
            </Button>
          </EmptyState>
        </Card>
      </PageContainer>
    )
  }

  const budget = config?.maxPages ?? 0
  const budgetUsed = budget > 0 ? (stats.processed / budget) * 100 : 0
  const statusEntries = Object.entries(stats.statusCounts).sort(([a], [b]) => a.localeCompare(b))
  const halted = Object.entries(stats.haltedOrigins)

  return (
    <PageContainer>
      <PageHeader
        title="Live Crawler"
        description="Watch a crawl as it happens and control it."
        badges={<CrawlStatusBadge status={status} />}
        actions={
          <>
            {running ? (
              <Button variant="secondary" onClick={pauseCrawl}>
                <Pause aria-hidden="true" /> Pause
              </Button>
            ) : null}
            {paused ? (
              <Button onClick={resumeCrawl}>
                <Play aria-hidden="true" /> Resume
              </Button>
            ) : null}
            {active ? (
              <>
                <Button variant="secondary" onClick={() => clearCrawlQueue()} disabled={stats.queueSize === 0}>
                  <Trash2 aria-hidden="true" /> Clear queue
                </Button>
                <Button variant="destructive" onClick={stopCrawl}>
                  <Square aria-hidden="true" /> Stop
                </Button>
              </>
            ) : null}
            {status === 'stopped' && canResume ? (
              <Button onClick={() => resumeStoppedCrawl()}>
                <Play aria-hidden="true" /> Continue crawl
              </Button>
            ) : null}
            {finished ? (
              <>
                <Button asChild variant="secondary">
                  <Link to="/new-crawl">
                    <Rocket aria-hidden="true" /> New crawl
                  </Link>
                </Button>
                <Button variant="ghost" onClick={resetCrawlSession}>
                  Clear results
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <Card variant="neon">
        <CardContent className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p role="status" aria-live="polite" className="font-medium">
              {finished ? `Crawl ${status}.` : ACTIVITY_LABELS[stats.activity]}
            </p>
            {stats.currentUrl ? (
              <p className="max-w-full truncate font-mono text-xs text-muted-foreground" title={stats.currentUrl}>
                {stats.currentUrl}
              </p>
            ) : null}
          </div>
          <Progress value={budgetUsed} label="Page budget used" />
          <p className="text-xs text-muted-foreground">
            {formatNumber(stats.processed)} of up to {formatNumber(budget)} pages fetched. The crawl ends earlier when there
            is nothing left to visit.
          </p>
        </CardContent>
      </Card>

      {halted.length > 0 ? (
        <Card className="border-warning/40">
          <CardContent className="flex gap-3 p-5 text-sm">
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
            <ul className="space-y-1">
              {halted.map(([origin, reason]) => (
                <li key={origin}>
                  <span className="font-mono">{origin}</span> was stopped early: {reason}.
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <section aria-label="Crawl statistics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard id="discovered" label="Discovered" icon={Compass} value={formatNumber(stats.discovered)} hint="Unique URLs found" />
        <MetricCard id="fetched" label="Fetched" icon={CircleCheck} value={formatNumber(stats.succeeded)} tone="success" hint="Pages read successfully" />
        <MetricCard id="failed" label="Failed" icon={CircleX} value={formatNumber(stats.failed)} tone="danger" hint="Errors, timeouts, no response" />
        <MetricCard id="skipped" label="Skipped" icon={SkipForward} value={formatNumber(stats.skipped)} tone="warning" hint="robots.txt, limits, cleared queue" />
        <MetricCard id="queue" label="In queue" icon={Layers} value={formatNumber(stats.queueSize)} tone="purple" hint={`${stats.inflight} in progress`} />
        <MetricCard id="elapsed" label="Elapsed" icon={Timer} value={formatDuration(stats.durationMs)} hint="Excludes paused time" />
        <MetricCard id="data" label="Data read" icon={Database} value={formatBytes(stats.bytes)} hint="HTML downloaded" />
        <Card className="flex flex-col gap-3 p-5">
          <p className="text-sm font-medium text-muted-foreground">Responses</p>
          {statusEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground">None yet</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5" aria-label="Responses by status">
              {statusEntries.map(([key, count]) => (
                <li key={key}>
                  <Badge variant={key === '200' ? 'success' : 'muted'}>
                    {key.replace(/_/g, ' ')} · {count}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Candidate leads</CardTitle>
          <CardDescription>
            Extracted from fetched pages with your{' '}
            <Link to="/extraction-rules" className="text-primary underline-offset-2 hover:underline">
              extraction rules
            </Link>
            . Pages with the same contact details are merged into one lead in{' '}
            <Link to="/leads" className="text-primary underline-offset-2 hover:underline">
              Lead Explorer
            </Link>
            , where you can review, suppress and delete them. Public contact details are not consent to be marketed to.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RecordsTable records={records} />
        </CardContent>
      </Card>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Results</CardTitle>
          <CardDescription>Every page the crawler handled, newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          <ResultsTable pages={pages} />
        </CardContent>
      </Card>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Crawl log</CardTitle>
          <CardDescription>What the crawler did and why, newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          <CrawlLog logs={logs} />
        </CardContent>
      </Card>
    </PageContainer>
  )
}
