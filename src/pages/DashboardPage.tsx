import { Link } from 'react-router-dom'
import {
  CircleX,
  FileCheck2,
  Gauge,
  Globe,
  Layers,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  Users,
} from 'lucide-react'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ActivityFeed } from '@/features/dashboard/activity-feed'
import { AnimatedNumber } from '@/features/dashboard/animated-number'
import { CrawlStatusBadge } from '@/features/dashboard/crawl-status-badge'
import { LeadDiscoveryChart } from '@/features/dashboard/lead-discovery-chart'
import { MetricCard } from '@/features/dashboard/metric-card'
import { NetworkGraphCard } from '@/features/dashboard/network-graph-card'
import { formatDuration, formatNumber, formatPercent } from '@/lib/format'
import { computeSuccessRate } from '@/lib/metrics'
import { useMetricsStore } from '@/store/metrics-store'

const principles = [
  'Crawl only sites you are authorized to crawl.',
  'robots.txt is respected and you confirm authorization before each crawl.',
  'CAPTCHAs, logins, paywalls and anti-bot protections are never bypassed.',
  'Public contact details are not consent to be marketed to.',
] as const

const formatCount = (value: number) => formatNumber(Math.round(value))

export default function DashboardPage() {
  const metrics = useMetricsStore((state) => state.metrics)
  const successRate = computeSuccessRate(metrics.pagesProcessed, metrics.failedRequests)

  return (
    <PageContainer>
      <PageHeader
        title="Dashboard"
        description="Live crawl metrics, activity and lead discovery at a glance."
        badges={<CrawlStatusBadge status={metrics.status} />}
        actions={
          <>
            <Button asChild>
              <Link to="/new-crawl">
                <Rocket aria-hidden="true" /> New crawl
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to="/extraction-rules">
                <SlidersHorizontal aria-hidden="true" /> Extraction rules
              </Link>
            </Button>
          </>
        }
      />

      <section aria-label="Crawl metrics" className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            id="discovered"
            label="Pages discovered"
            icon={Globe}
            tone="cyan"
            value={<AnimatedNumber value={metrics.pagesDiscovered} format={formatCount} />}
            hint="Unique URLs found"
          />
          <MetricCard
            id="processed"
            label="Pages processed"
            icon={FileCheck2}
            tone="purple"
            value={<AnimatedNumber value={metrics.pagesProcessed} format={formatCount} />}
            hint="Fetched and parsed"
          />
          <MetricCard
            id="leads"
            label="Unique leads"
            icon={Users}
            tone="success"
            value={<AnimatedNumber value={metrics.uniqueLeads} format={formatCount} />}
            hint="After merging duplicates"
          />
          <MetricCard
            id="failed"
            label="Failed requests"
            icon={CircleX}
            tone="danger"
            value={<AnimatedNumber value={metrics.failedRequests} format={formatCount} />}
            hint="Timeouts, CORS and HTTP errors"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard
            id="queue"
            label="Queue size"
            icon={Layers}
            tone="cyan"
            value={<AnimatedNumber value={metrics.queueSize} format={formatCount} />}
            hint="URLs waiting to be fetched"
          />
          <MetricCard
            id="duration"
            label="Crawl duration"
            icon={Timer}
            tone="purple"
            value={formatDuration(metrics.durationMs)}
            hint="Elapsed time of the current crawl"
          />
          <MetricCard
            id="success"
            label="Success rate"
            icon={Gauge}
            tone="success"
            value={
              successRate === null ? (
                <>
                  <span aria-hidden="true">–</span>
                  <span className="sr-only">Not available yet</span>
                </>
              ) : (
                <AnimatedNumber value={successRate} format={(value) => formatPercent(value)} />
              )
            }
            hint="Processed pages without errors"
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <LeadDiscoveryChart />
        </div>
        <div className="xl:col-span-2">
          <ActivityFeed />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <NetworkGraphCard />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-success" aria-hidden="true" /> Responsible crawling
            </CardTitle>
            <CardDescription>The rules NEXUS CRAWLER is built around.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground marker:text-primary">
              {principles.map((principle) => (
                <li key={principle}>{principle}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  )
}
