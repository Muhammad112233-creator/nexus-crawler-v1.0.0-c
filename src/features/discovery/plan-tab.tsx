import { useState } from 'react'
import { ExternalLink, Save, Send, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { SourceTable } from '@/features/discovery/source-table'
import { UrlImport } from '@/features/discovery/url-import'
import { DEFAULT_BRIEF, hasSearchTerms, LIMITS, normalizeBrief, type DiscoveryBrief, type Scope } from '@/discovery/brief'
import { buildSearchLinks } from '@/discovery/search-links'
import { ACCESS_LABELS, ENGINE_LABELS, ENGINES, SOURCES, type Engine } from '@/discovery/sources'
import { MAX_KEYWORDS_PER_LIST, parseKeywordList } from '@/leads/keywords'
import { useDiscoveryStore } from '@/store/discovery-store'
import { useLeadSettingsStore } from '@/store/lead-settings-store'

const KEYWORD_FIELDS = [
  { key: 'primary', label: 'Primary keywords', hint: 'Core terms. A search link looks for any of them.' },
  { key: 'secondary', label: 'Secondary keywords', hint: 'Supporting terms, used only when you give no primary terms or phrases.' },
  { key: 'exact', label: 'Exact phrases', hint: 'Searched word for word, in quotes.' },
  { key: 'negative', label: 'Negative keywords', hint: 'Left out of the search with a minus sign.' },
] as const

const textOf = (brief: DiscoveryBrief) => ({
  primary: brief.keywords.primary.join('\n'),
  secondary: brief.keywords.secondary.join('\n'),
  exact: brief.keywords.exact.join('\n'),
  negative: brief.keywords.negative.join('\n'),
})

/** The form. The page remounts it (by key) when a saved plan is loaded, so the typed text is rebuilt from the draft. */
export function PlanTab() {
  const draft = useDiscoveryStore((state) => state.draft)
  const setDraft = useDiscoveryStore((state) => state.setDraft)
  const [text, setText] = useState(() => textOf(draft))
  const [message, setMessage] = useState('')

  const links = buildSearchLinks(draft)
  const terms = hasSearchTerms(draft)

  function setKeywordText(key: keyof typeof text, value: string) {
    const next = { ...text, [key]: value }
    setText(next)
    setDraft({
      keywords: {
        primary: parseKeywordList(next.primary),
        secondary: parseKeywordList(next.secondary),
        exact: parseKeywordList(next.exact),
        negative: parseKeywordList(next.negative),
      },
    })
  }

  function toggleSource(id: string, on: boolean) {
    setDraft({ sources: on ? [...draft.sources, id] : draft.sources.filter((item) => item !== id) })
  }

  const num = (key: 'maxResults' | 'maxDepth' | 'requestDelayMs') => (
    <Input
      id={`brief-${key}`}
      type="number"
      inputMode="numeric"
      min={LIMITS[key].min}
      max={LIMITS[key].max}
      value={draft[key]}
      onChange={(event) => setDraft({ [key]: event.target.value } as Partial<DiscoveryBrief>)}
    />
  )

  return (
    <div className="space-y-6">
      <p role="note" className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm text-muted-foreground">
        A search plan searches nothing by itself. NEXUS CRAWLER runs in your browser, which cannot read search engines or social networks. It builds search links that <strong>you</strong> open, and it can crawl public sites you are authorized to crawl. It never logs in, solves a CAPTCHA or uses private content, and a source is never listed as searched unless the app actually fetched it.
      </p>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>What are you looking for?</CardTitle>
          <CardDescription>Keywords, place and language. Keywords are saved with the form.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {KEYWORD_FIELDS.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={`brief-kw-${field.key}`}>{field.label}</Label>
                <Textarea id={`brief-kw-${field.key}`} rows={3} value={text[field.key]} onChange={(event) => setKeywordText(field.key, event.target.value)} aria-describedby={`brief-kw-${field.key}-hint`} />
                <p id={`brief-kw-${field.key}-hint`} className="text-xs text-muted-foreground">{field.hint} One per line, up to {MAX_KEYWORDS_PER_LIST}.</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="brief-scope">Where</Label>
              <NativeSelect id="brief-scope" value={draft.scope} onChange={(event) => setDraft({ scope: event.target.value as Scope })}>
                <option value="worldwide">Worldwide</option>
                <option value="country">A country or city</option>
                <option value="region">A region</option>
              </NativeSelect>
            </div>
            {draft.scope !== 'worldwide' ? (
              <div className="space-y-1.5">
                <Label htmlFor="brief-country">Country</Label>
                <Input id="brief-country" value={draft.country} maxLength={80} onChange={(event) => setDraft({ country: event.target.value })} placeholder="Pakistan" />
              </div>
            ) : null}
            {draft.scope === 'country' ? (
              <div className="space-y-1.5">
                <Label htmlFor="brief-city">City (optional)</Label>
                <Input id="brief-city" value={draft.city} maxLength={80} onChange={(event) => setDraft({ city: event.target.value })} placeholder="Lahore" />
              </div>
            ) : null}
            {draft.scope === 'region' ? (
              <div className="space-y-1.5">
                <Label htmlFor="brief-region">Region or state</Label>
                <Input id="brief-region" value={draft.region} maxLength={80} onChange={(event) => setDraft({ region: event.target.value })} placeholder="Punjab" />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="brief-language">Language of the pages</Label>
              <Input id="brief-language" value={draft.language} maxLength={40} onChange={(event) => setDraft({ language: event.target.value })} placeholder="English, Urdu…" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="brief-category">Category or industry</Label>
              <Input id="brief-category" value={draft.category} maxLength={80} onChange={(event) => setDraft({ category: event.target.value })} placeholder="Real estate agency" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Where to look</CardTitle>
          <CardDescription>Each source shows what the app can really do with it.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">Sources</legend>
            {SOURCES.map((source) => (
              <label key={source.id} className="flex items-start gap-2.5 rounded-lg border p-2.5 text-sm has-[:checked]:border-primary/50 has-[:checked]:bg-primary/5">
                <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-primary)]" checked={draft.sources.includes(source.id)} onChange={(event) => toggleSource(source.id, event.target.checked)} />
                <span className="min-w-0 space-y-1">
                  <span className="block font-medium">{source.label}</span>
                  <Badge variant={source.access === 'crawlable' ? 'success' : source.access === 'import-only' ? 'accent' : 'warning'}>{ACCESS_LABELS[source.access]}</Badge>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="brief-engine">Search engine for social links</Label>
              <NativeSelect id="brief-engine" value={draft.engine} onChange={(event) => setDraft({ engine: event.target.value as Engine })}>
                {ENGINES.map((engine) => <option key={engine} value={engine}>{ENGINE_LABELS[engine]}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5"><Label htmlFor="brief-maxResults">Most pages to fetch</Label>{num('maxResults')}</div>
            <div className="space-y-1.5"><Label htmlFor="brief-maxDepth">Link depth</Label>{num('maxDepth')}</div>
            <div className="space-y-1.5"><Label htmlFor="brief-requestDelayMs">Pause between requests (ms)</Label>{num('requestDelayMs')}</div>
          </div>
          <p className="text-xs text-muted-foreground">Pages, depth and pause are applied to the crawl that starts from New Crawl. Duplicates are always merged and never counted twice.</p>
        </CardContent>
      </Card>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Search links</CardTitle>
          <CardDescription>You open these yourself. NEXUS CRAWLER does not fetch what they show.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!terms ? (
            <p className="text-sm text-muted-foreground">Add at least one keyword or phrase to get links.</p>
          ) : links.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tick a search engine or a social platform above to get links.</p>
          ) : (
            <ul className="space-y-2">
              {links.map((link) => (
                <li key={link.sourceId} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{link.label}</p>
                    <p className="font-mono text-xs break-words text-muted-foreground">{link.query}</p>
                  </div>
                  <Button asChild variant="secondary" size="sm" className="shrink-0">
                    <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${link.label} in a new tab`}>
                      <ExternalLink aria-hidden="true" /> Open
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <Button
              onClick={() => {
                const entry = useDiscoveryStore.getState().save(draft)
                setMessage(`Plan saved as “${entry.title}”. Nothing was searched.`)
              }}
              disabled={!terms}
            >
              <Save aria-hidden="true" /> Save this plan
            </Button>
            <Button
              variant="secondary"
              disabled={!terms}
              onClick={() => {
                useLeadSettingsStore.getState().setKeywords(draft.keywords)
                setMessage('These keywords now score your leads. All leads you have were re-scored.')
              }}
            >
              <Send aria-hidden="true" /> Use these keywords for scoring
            </Button>
            <Button variant="ghost" onClick={() => { setText(textOf(DEFAULT_BRIEF)); useDiscoveryStore.getState().replaceDraft(normalizeBrief(DEFAULT_BRIEF)); setMessage('Form cleared.') }}>
              <Trash2 aria-hidden="true" /> Clear form
            </Button>
          </div>
          <p role="status" className="min-h-5 text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>

      <UrlImport />

      <section aria-labelledby="source-heading" className="space-y-3">
        <h2 id="source-heading" className="text-lg font-semibold">Source availability</h2>
        <SourceTable />
      </section>
    </div>
  )
}
