import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Download, Users } from 'lucide-react'
import { EmptyState } from '@/components/layout/empty-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { RankedBars } from '@/features/analytics/ranked-bars'
import { SegmentedBar } from '@/features/analytics/segmented-bar'
import { WorldMap } from '@/features/analytics/world-map'
import { AnimatedNumber } from '@/features/dashboard/animated-number'
import { keywordStats } from '@/analytics/keyword-stats'
import { summarizeLeads } from '@/analytics/summary'
import { buildSummaryCsv } from '@/analytics/summary-export'
import { downloadFile } from '@/exports/download'
import { exportFilename } from '@/exports/leads-export'
import { formatNumber, formatPercent } from '@/lib/format'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useLeadsStore } from '@/store/leads-store'
import { useMetricsStore } from '@/store/metrics-store'
import { useState } from 'react'

const count = (value: number) => formatNumber(Math.round(value))

function Panel({ title, description, children, index }: { title: string; description?: string; children: React.ReactNode; index: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.35, delay: reduce ? 0 : index * 0.05 }}>
      <Card className="h-full">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </motion.div>
  )
}

/** The global discovery dashboard. Every number comes from the leads this browser actually holds. */
export function ResultsTab() {
  const leads = useLeadsStore((state) => state.leads)
  const keywords = useLeadSettingsStore((state) => state.keywords)
  const metrics = useMetricsStore((state) => state.metrics)
  const [message, setMessage] = useState('')

  const summary = useMemo(() => summarizeLeads(leads), [leads])
  const kw = useMemo(() => keywordStats(leads, keywords), [leads, keywords])
  const crawling = metrics.status === 'running' || metrics.status === 'paused'
  const progress = metrics.pagesDiscovered > 0 ? metrics.pagesProcessed / metrics.pagesDiscovered : 0

  if (leads.length === 0 && !crawling) {
    return (
      <Card>
        <CardContent>
          <EmptyState icon={Users} title="No leads to analyse yet" description="Results appear here after a crawl finds leads. Nothing is estimated or filled in for you.">
            <Button asChild><Link to="/new-crawl">Start a crawl</Link></Button>
          </EmptyState>
        </CardContent>
      </Card>
    )
  }

  const relevance = summary.relevance
  const verification = summary.verification

  return (
    <div className="space-y-6">
      <section aria-label="Crawl progress" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Leads', summary.total],
          ['With an email', summary.withEmail],
          ['With a phone number', summary.withPhone],
          ['With a declared website', summary.withWebsite],
        ].map(([label, value], index) => (
          <Panel key={label} title={String(label)} index={index}>
            <p className="text-3xl font-bold tabular-nums"><AnimatedNumber value={Number(value)} format={count} /></p>
            {label === 'Leads' && summary.averageQuality !== null ? <p className="mt-1 text-xs text-muted-foreground">Average completeness {summary.averageQuality}%</p> : null}
          </Panel>
        ))}
      </section>

      {crawling ? (
        <Card>
          <CardContent className="space-y-2 pt-5">
            <p className="text-sm">
              Crawl {metrics.status}: {formatNumber(metrics.pagesProcessed)} of {formatNumber(metrics.pagesDiscovered)} discovered pages processed ({formatPercent(progress, 0)}), {formatNumber(metrics.queueSize)} waiting.
            </p>
            <Progress value={Math.round(progress * 100)} label="Pages processed out of pages discovered" />
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Relevant or not" description="Scored by your keywords, never by guesswork." index={4}>
          {kw.empty ? <p className="mb-3 text-sm text-muted-foreground">No keywords are set, so nothing is scored. Add keywords on the Plan tab and choose “Use these keywords for scoring”.</p> : null}
          <SegmentedBar
            caption={`Relevance of ${summary.total} leads`}
            parts={[
              { label: 'Relevant', count: relevance.relevant, tone: 'success' },
              { label: 'Possibly relevant', count: relevance.possible, tone: 'primary' },
              { label: 'Not relevant', count: relevance.irrelevant, tone: 'muted' },
              { label: 'Excluded by a negative keyword', count: relevance.excluded, tone: 'danger' },
              { label: 'Not scored', count: relevance.unscored, tone: 'accent' },
            ]}
          />
        </Panel>
        <Panel title="Verified or not" description="Format checks only. No email was sent and no number was called." index={5}>
          <SegmentedBar
            caption={`Verification of ${summary.total} leads`}
            parts={[
              { label: 'Verified by you', count: verification['manually-verified'], tone: 'success' },
              { label: 'Format-checked only', count: verification['format-checked'], tone: 'primary' },
              { label: 'Unverified', count: verification.unverified, tone: 'muted' },
            ]}
          />
        </Panel>
      </div>

      <Panel title="Leads by country" description="Where the pages say each business is." index={6}>
        {summary.map.bubbles.length > 0 ? (
          <WorldMap bubbles={summary.map.bubbles} notPlaced={summary.map.notPlaced} noCountry={summary.map.noCountry} />
        ) : (
          <p className="text-sm text-muted-foreground">No lead states a country this app recognises, so there is nothing to place on the map.{summary.map.noCountry > 0 ? ` ${formatNumber(summary.map.noCountry)} lead${summary.map.noCountry === 1 ? ' has' : 's have'} no country at all.` : ''}</p>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="By country" index={7}><RankedBars rows={summary.byCountry} /></Panel>
        <Panel title="By industry" index={8}><RankedBars rows={summary.byIndustry} /></Panel>
        <Panel title="By city" index={9}><RankedBars rows={summary.byCity} /></Panel>
        <Panel title="Where the page was found" description="Only pages the crawler actually fetched are counted." index={10}>
          <RankedBars rows={summary.bySourceKind} />
          <h3 className="mt-4 mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Top sites</h3>
          <RankedBars rows={summary.bySourceHost} />
          {summary.socialPresence.length > 0 ? (
            <>
              <h3 className="mt-4 mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Social profiles the pages list</h3>
              <RankedBars rows={summary.socialPresence} />
            </>
          ) : null}
        </Panel>
      </div>

      <Panel title="Keyword analytics" description="How many leads each keyword matched." index={11}>
        {kw.empty ? (
          <p className="text-sm text-muted-foreground">No keywords are set.</p>
        ) : (
          <div className="space-y-4">
            <RankedBars rows={kw.stats.map((stat) => ({ label: stat.kind === 'negative' ? `− ${stat.keyword}` : stat.keyword, count: stat.leads }))} />
            <p className="text-xs text-muted-foreground">
              {formatNumber(kw.noMatch)} lead{kw.noMatch === 1 ? '' : 's'} matched no keyword. A row starting with “−” is a negative keyword; its number is how many leads it excluded.
            </p>
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={() => {
            const name = exportFilename('summary', 'csv')
            downloadFile(name, 'text/csv', buildSummaryCsv(summary, kw))
            setMessage(`Downloaded ${name}.`)
          }}
        >
          <Download aria-hidden="true" /> Download these numbers (CSV)
        </Button>
        <Button asChild variant="ghost"><Link to="/export">Export the leads themselves</Link></Button>
        <p role="status" className="text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  )
}
