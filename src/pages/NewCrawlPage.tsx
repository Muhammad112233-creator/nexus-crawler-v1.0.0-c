import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Info, Play, ShieldCheck, TriangleAlert } from 'lucide-react'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { CONFIG_LIMITS, MIN_DELAY_NON_LOCAL_MS, localAddressWarnings, originsOf } from '@/crawler/config'
import { startCrawl } from '@/crawler/session'
import type { AuthorizationBasis } from '@/crawler/types'
import { BASIS_OPTIONS, FIXTURE_SEED, canIgnoreRobots, formToConfig, splitLines } from '@/features/new-crawl/form'
import { NumberField } from '@/features/new-crawl/number-field'
import { useCrawlDraftStore } from '@/store/crawl-draft-store'
import { useCrawlStore } from '@/store/crawl-store'

export default function NewCrawlPage() {
  const navigate = useNavigate()
  const values = useCrawlDraftStore((state) => state.values)
  const update = useCrawlDraftStore((state) => state.update)
  const status = useCrawlStore((state) => state.status)
  const [submitErrors, setSubmitErrors] = useState<string[]>([])

  const active = status === 'running' || status === 'paused'
  const warnings = useMemo(
    () => localAddressWarnings(originsOf({ seedUrls: splitLines(values.seedsText), additionalOrigins: splitLines(values.originsText) })),
    [values.seedsText, values.originsText],
  )
  const seedCount = splitLines(values.seedsText).length
  const robotsLocked = !canIgnoreRobots(values.basis)

  function chooseBasis(basis: AuthorizationBasis) {
    update(canIgnoreRobots(basis) ? { basis } : { basis, respectRobots: true })
  }

  function useFixtureSite() {
    update({ seedsText: FIXTURE_SEED, originsText: '', basis: 'owner', respectRobots: true, requestDelayMs: '100' })
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const result = startCrawl(formToConfig(values))
    if (result.ok) {
      setSubmitErrors([])
      void navigate('/live-crawler')
    } else {
      setSubmitErrors(result.errors)
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="New Crawl"
        description="Choose what to crawl, set polite limits and confirm you are authorized. Everything runs in this browser."
      />

      {active ? (
        <Card variant="neon">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
            <p>A crawl is {status}. Stop it on the Live Crawler page before starting another.</p>
            <Button asChild variant="secondary" size="sm">
              <Link to="/live-crawler">Open Live Crawler</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card variant="glass" className="border-warning/30">
        <CardContent className="flex gap-3 p-5 text-sm">
          <Info className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
          <div className="space-y-1.5 text-muted-foreground">
            <p className="font-medium text-foreground">What a browser-only crawler can and cannot reach</p>
            <p>
              A browser may only read another website if that site allows it with CORS headers. Most public sites do not,
              and NEXUS CRAWLER will not work around that: there is no proxy and no bypass. It works for your own sites,
              sites that deliberately allow cross-origin reads, and the local test site below. When a request fails, the
              browser does not say whether the cause was CORS or the network, so the app reports it as &ldquo;no response&rdquo;.
            </p>
          </div>
        </CardContent>
      </Card>

      <form onSubmit={onSubmit} className="space-y-6" noValidate aria-label="New crawl settings">
        <Card variant="glass">
          <CardHeader>
            <CardTitle>Where to start</CardTitle>
            <CardDescription>http and https addresses only. The crawler stays on these sites and any extra origins you list.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="seeds">Seed URLs (one per line)</Label>
                <Badge variant="muted">
                  {seedCount} / {CONFIG_LIMITS.seedUrls.max}
                </Badge>
              </div>
              <Textarea
                id="seeds"
                value={values.seedsText}
                onChange={(event) => update({ seedsText: event.target.value })}
                placeholder="https://example.com/"
                spellCheck={false}
                autoComplete="off"
                aria-describedby="seeds-hint"
              />
              <p id="seeds-hint" className="text-xs text-muted-foreground">
                Credentials in a URL (https://user:pass@host) are rejected. Fragments and tracking parameters are removed.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="origins">Additional allowed origins (optional, one per line)</Label>
              <Textarea
                id="origins"
                className="min-h-16"
                value={values.originsText}
                onChange={(event) => update({ originsText: event.target.value })}
                placeholder="https://www.example.com"
                spellCheck={false}
                autoComplete="off"
                aria-describedby="origins-hint"
              />
              <p id="origins-hint" className="text-xs text-muted-foreground">
                Links to any origin not listed here (or among the seeds) are never requested.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border p-3 text-sm">
              <Button type="button" variant="secondary" size="sm" onClick={useFixtureSite}>
                Use the local test site
              </Button>
              <p className="min-w-0 flex-1 text-muted-foreground">
                Run <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">npm run fixtures</code> in a second
                terminal first. It serves safe sample pages on <span className="font-mono text-xs">localhost:4400</span>.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card variant="glass">
          <CardHeader>
            <CardTitle>Limits</CardTitle>
            <CardDescription>Conservative defaults. Higher limits put more load on the sites you crawl.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <NumberField
              label="Maximum depth"
              hint={`Seeds are depth 0. ${CONFIG_LIMITS.maxDepth.min}–${CONFIG_LIMITS.maxDepth.max}.`}
              value={values.maxDepth}
              onChange={(maxDepth) => update({ maxDepth })}
              min={CONFIG_LIMITS.maxDepth.min}
              max={CONFIG_LIMITS.maxDepth.max}
            />
            <NumberField
              label="Maximum pages"
              hint={`Page requests, not counting robots.txt. Up to ${CONFIG_LIMITS.maxPages.max}.`}
              value={values.maxPages}
              onChange={(maxPages) => update({ maxPages })}
              min={CONFIG_LIMITS.maxPages.min}
              max={CONFIG_LIMITS.maxPages.max}
            />
            <NumberField
              label="Delay between requests (ms)"
              hint={`At least ${MIN_DELAY_NON_LOCAL_MS} ms unless the site is on this computer.`}
              value={values.requestDelayMs}
              onChange={(requestDelayMs) => update({ requestDelayMs })}
              min={CONFIG_LIMITS.requestDelayMs.min}
              max={CONFIG_LIMITS.requestDelayMs.max}
              step={50}
            />
            <NumberField
              label="Request timeout (seconds)"
              hint="Covers the whole response, including the body."
              value={values.timeoutSeconds}
              onChange={(timeoutSeconds) => update({ timeoutSeconds })}
              min={1}
              max={CONFIG_LIMITS.timeoutMs.max / 1000}
              step={0.5}
            />
            <NumberField
              label="Maximum response size (MiB)"
              hint="Larger responses are cancelled while downloading."
              value={values.maxResponseMiB}
              onChange={(maxResponseMiB) => update({ maxResponseMiB })}
              min={CONFIG_LIMITS.maxResponseBytes.min / (1024 * 1024)}
              max={CONFIG_LIMITS.maxResponseBytes.max / (1024 * 1024)}
              step={0.5}
            />
            <NumberField
              label="Parallel requests per site"
              hint="1 is the politest. Maximum 4."
              value={values.concurrencyPerOrigin}
              onChange={(concurrencyPerOrigin) => update({ concurrencyPerOrigin })}
              min={CONFIG_LIMITS.concurrencyPerOrigin.min}
              max={CONFIG_LIMITS.concurrencyPerOrigin.max}
            />
            <NumberField
              label="Retries"
              hint="For timeouts, network errors and 429/502/503/504 only."
              value={values.maxRetries}
              onChange={(maxRetries) => update({ maxRetries })}
              min={CONFIG_LIMITS.maxRetries.min}
              max={CONFIG_LIMITS.maxRetries.max}
            />
          </CardContent>
        </Card>

        <Card variant="glass">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" /> Authorization
            </CardTitle>
            <CardDescription>
              You are responsible for crawling only where you are allowed to. This is recorded with the crawl. CAPTCHAs,
              logins, paywalls and anti-bot protections are never bypassed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="basis">On what basis may you crawl these sites?</Label>
              <NativeSelect id="basis" value={values.basis} onChange={(event) => chooseBasis(event.target.value as AuthorizationBasis)}>
                {BASIS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </NativeSelect>
              <p className="text-xs text-muted-foreground">{BASIS_OPTIONS.find((option) => option.value === values.basis)?.description}</p>
            </div>

            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
              <div className="space-y-0.5">
                <Label htmlFor="robots">Respect robots.txt</Label>
                <p id="robots-hint" className="text-xs text-muted-foreground">
                  {robotsLocked
                    ? 'Always on for this basis. A missing or unreadable robots.txt is handled per RFC 9309.'
                    : 'Recommended. Turn off only for sites you own or are explicitly permitted to crawl.'}
                </p>
              </div>
              <Switch
                id="robots"
                checked={values.respectRobots}
                disabled={robotsLocked}
                onCheckedChange={(respectRobots) => update({ respectRobots })}
                aria-describedby="robots-hint"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes">Notes (optional)</Label>
              <Textarea
                id="notes"
                className="min-h-16 font-sans"
                maxLength={500}
                value={values.notes}
                onChange={(event) => update({ notes: event.target.value })}
                placeholder="For example: permission email from the site owner, 2026-11-20"
              />
            </div>

            <div className="flex items-start gap-3">
              <input
                id="authorized"
                type="checkbox"
                className="mt-1 size-4 shrink-0 accent-[var(--color-primary)]"
                checked={values.authorized}
                onChange={(event) => update({ authorized: event.target.checked })}
              />
              <Label htmlFor="authorized" className="leading-snug font-normal">
                I confirm that I am authorized to crawl the sites listed above on the basis I selected, and that I will
                follow their terms and applicable law. This confirmation is asked again for every crawl.
              </Label>
            </div>
          </CardContent>
        </Card>

        {warnings.length > 0 ? (
          <Card variant="glass" className="border-warning/30">
            <CardContent className="flex gap-3 p-5 text-sm">
              <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
              <ul className="space-y-1.5 text-muted-foreground">
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}

        <div aria-live="assertive" role="alert" className={submitErrors.length === 0 ? 'sr-only' : undefined}>
          {submitErrors.length > 0 ? (
            <Card className="border-destructive/50">
              <CardContent className="space-y-2 p-5 text-sm">
                <p className="font-medium text-destructive">The crawl was not started. Fix these first:</p>
                <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                  {submitErrors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={active}>
            <Play aria-hidden="true" /> Start crawl
          </Button>
          <Button type="button" variant="ghost" onClick={() => useCrawlDraftStore.getState().reset()}>
            Reset form
          </Button>
        </div>
      </form>
    </PageContainer>
  )
}
