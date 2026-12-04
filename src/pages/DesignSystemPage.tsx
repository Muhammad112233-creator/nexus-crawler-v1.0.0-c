import { useState, type ReactNode } from 'react'
import { motion, type Variants } from 'framer-motion'
import { Download, Info, Play, ShieldCheck, Trash2 } from 'lucide-react'
import { Wordmark } from '@/components/brand/logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { colors, type ColorToken } from '@/design/tokens'
import { usePageTitle } from '@/hooks/use-page-title'

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
}

const item: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
}

const swatches: ReadonlyArray<{ token: ColorToken; label: string }> = [
  { token: 'background', label: 'Background' },
  { token: 'card', label: 'Card' },
  { token: 'primary', label: 'Cyan' },
  { token: 'accent', label: 'Purple' },
  { token: 'success', label: 'Success' },
  { token: 'warning', label: 'Warning' },
  { token: 'destructive', label: 'Danger' },
  { token: 'mutedForeground', label: 'Muted text' },
]

interface SectionProps {
  id: string
  title: string
  description?: string
  children: ReactNode
}

function Section({ id, title, description, children }: SectionProps) {
  const headingId = `${id}-heading`
  return (
    <motion.section variants={item} aria-labelledby={headingId} className="space-y-4">
      <div>
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </motion.section>
  )
}

export function DesignSystemPage() {
  usePageTitle('Design system')
  const [loading, setLoading] = useState(false)
  const [robotsEnabled, setRobotsEnabled] = useState(true)
  const [seed, setSeed] = useState('https://example.com')

  const seedInvalid = seed.length > 0 && !/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(seed)

  function simulateLoading() {
    setLoading(true)
    window.setTimeout(() => setLoading(false), 1600)
  }

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-10 sm:px-6"
    >
      <motion.header variants={item} className="space-y-4">
        <Wordmark />
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Design system</h1>
        <p className="max-w-2xl text-muted-foreground">
          Stage 1 foundation. Every control below is keyboard accessible, meets WCAG AA contrast and respects
          reduced-motion preferences.
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge>
            <ShieldCheck /> Frontend only
          </Badge>
          <Badge variant="accent">No backend</Badge>
          <Badge variant="success">Zero cost</Badge>
        </div>
      </motion.header>

      <Section id="colors" title="Colour" description="Dark palette tuned for dense data tables and live metrics.">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {swatches.map(({ token, label }) => (
            <li key={token} className="rounded-lg border bg-card p-3">
              <div className="h-10 rounded-md border" style={{ backgroundColor: colors[token] }} aria-hidden="true" />
              <p className="mt-2 text-sm font-medium">{label}</p>
              <p className="font-mono text-xs text-muted-foreground">{colors[token]}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="type" title="Typography" description="Inter for the interface, JetBrains Mono for URLs, selectors and logs.">
        <Card>
          <CardContent className="space-y-2 pt-5">
            <p className="text-2xl font-semibold tracking-tight">Discover leads responsibly</p>
            <p className="text-base">Crawl only what you are authorized to crawl, and keep every record on your device.</p>
            <p className="text-sm text-muted-foreground">Secondary text for hints, timestamps and helper copy.</p>
            <p className="rounded-md bg-background/70 p-3 font-mono text-sm text-primary">
              GET https://example.com/contact → 200 OK · 14.2 KB · 182 ms
            </p>
          </CardContent>
        </Card>
      </Section>

      <Section id="buttons" title="Buttons" description="Variants, sizes and a loading state.">
        <div className="flex flex-wrap items-center gap-3">
          <Button>
            <Play /> Start crawl
          </Button>
          <Button variant="accent">Accent</Button>
          <Button variant="secondary">
            <Download /> Export
          </Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">
            <Trash2 /> Delete
          </Button>
          <Button variant="link">Link</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
          <Button loading={loading} onClick={simulateLoading}>
            {loading ? 'Working…' : 'Try loading state'}
          </Button>
        </div>
      </Section>

      <Section id="badges" title="Badges" description="Status chips for crawl state, review state and consent evidence.">
        <div className="flex flex-wrap gap-2">
          <Badge>Running</Badge>
          <Badge variant="accent">Queued</Badge>
          <Badge variant="success">Verified</Badge>
          <Badge variant="warning">Needs review</Badge>
          <Badge variant="destructive">Suppressed</Badge>
          <Badge variant="muted">Unknown</Badge>
          <Badge variant="outline">Outline</Badge>
        </div>
      </Section>

      <Section id="forms" title="Form controls" description="Labels are always attached; invalid state is announced, not colour-only.">
        <Card>
          <CardContent className="grid gap-6 pt-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="seed-url">Seed URL</Label>
              <Input
                id="seed-url"
                inputMode="url"
                autoComplete="off"
                value={seed}
                onChange={(event) => setSeed(event.target.value)}
                aria-invalid={seedInvalid}
                aria-describedby="seed-url-help"
              />
              <p id="seed-url-help" role={seedInvalid ? 'alert' : undefined} className="text-xs text-muted-foreground">
                {seedInvalid ? 'Enter a full http:// or https:// address.' : 'Only http and https addresses are accepted.'}
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Switch
                id="robots"
                checked={robotsEnabled}
                onCheckedChange={setRobotsEnabled}
                aria-describedby="robots-help"
              />
              <div className="space-y-1">
                <Label htmlFor="robots">Respect robots.txt</Label>
                <p id="robots-help" className="text-xs text-muted-foreground">
                  {robotsEnabled ? 'Disallowed paths will be skipped.' : 'Not recommended. Only for sites you own.'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </Section>

      <Section id="feedback" title="Tooltips and loading" description="Tooltips open on hover and keyboard focus.">
        <div className="flex flex-wrap items-center gap-6">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="secondary" size="icon" aria-label="About request delay">
                <Info />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Delay between requests to the same origin.</TooltipContent>
          </Tooltip>
          <Spinner label="Loading preview" className="size-6 text-primary" />
          <div className="w-64 space-y-2" role="status" aria-label="Loading leads">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      </Section>

      <Section id="surfaces" title="Surfaces" description="Solid, glass and neon cards.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Solid</CardTitle>
              <CardDescription>Default data surface.</CardDescription>
            </CardHeader>
          </Card>
          <Card variant="glass">
            <CardHeader>
              <CardTitle>Glass</CardTitle>
              <CardDescription>Translucent with blur.</CardDescription>
            </CardHeader>
          </Card>
          <Card variant="neon">
            <CardHeader>
              <CardTitle>Neon</CardTitle>
              <CardDescription>Reserved for active focus.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </Section>
    </motion.div>
  )
}

export default DesignSystemPage
