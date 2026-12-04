import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { ExtractedRecord, Sourced } from '@/extraction/types'
import { FIELD_LABELS } from '@/extraction/types'
import { SAMPLE_PAGE_HTML, SAMPLE_PAGE_URL } from '@/features/extraction/sample-page'
import { MAX_PREVIEW_HTML, type Preview } from '@/features/extraction/use-preview'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9rem_1fr]">
      <dt className="text-xs font-medium text-muted-foreground uppercase">{label}</dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  )
}

function Value({ item }: { item: Sourced<string> | null }) {
  if (!item) return <span className="text-muted-foreground">Not found</span>
  return (
    <>
      {item.value}
      <Badge variant="muted" className="ml-2">
        {item.from === 'rule' ? `rule: ${item.rule}` : item.from}
      </Badge>
    </>
  )
}

function RecordDetails({ record }: { record: ExtractedRecord }) {
  const { fields } = record
  return (
    <dl className="space-y-2.5" aria-label="Extracted values">
      <Row label={FIELD_LABELS.name}><Value item={fields.name} /></Row>
      <Row label={FIELD_LABELS.website}><Value item={fields.website} /></Row>
      <Row label={FIELD_LABELS.email}>
        {fields.emails.length === 0 ? <span className="text-muted-foreground">Not found</span> : fields.emails.map((email) => <p key={email.value}><Value item={email} /></p>)}
      </Row>
      <Row label={FIELD_LABELS.phone}>
        {fields.phones.length === 0 ? <span className="text-muted-foreground">Not found</span> : fields.phones.map((phone) => <p key={phone.value}><Value item={phone} /></p>)}
      </Row>
      <Row label={FIELD_LABELS.social}>
        {fields.socials.length === 0 ? (
          <span className="text-muted-foreground">Not found</span>
        ) : (
          fields.socials.map((social) => (
            <p key={social.value.url}>
              {social.value.platform}: <span className="font-mono text-xs">{social.value.url}</span>
              <Badge variant="muted" className="ml-2">{social.from}</Badge>
            </p>
          ))
        )}
      </Row>
      <Row label={FIELD_LABELS.city}><Value item={fields.city} /></Row>
      <Row label={FIELD_LABELS.country}><Value item={fields.country} /></Row>
      <Row label={FIELD_LABELS.industry}><Value item={fields.industry} /></Row>
      <Row label={FIELD_LABELS.description}><Value item={fields.description} /></Row>
      {Object.entries(record.custom).map(([column, values]) => (
        <Row key={column} label={column}>{values.join('; ')}</Row>
      ))}
    </dl>
  )
}

export function PreviewPanel({ preview }: { preview: Preview }) {
  const { html, setHtml, url, setUrl, output, problem } = preview
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="preview-url">Address of the page (to resolve relative links)</Label>
          <Input id="preview-url" className="font-mono" value={url} onChange={(event) => setUrl(event.target.value)} spellCheck={false} autoComplete="off" />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="preview-html">Page HTML</Label>
            <span className="text-xs text-muted-foreground">
              {html.length.toLocaleString('en-US')} / {MAX_PREVIEW_HTML.toLocaleString('en-US')}
            </span>
          </div>
          <Textarea id="preview-html" className="min-h-72 text-xs" value={html} onChange={(event) => setHtml(event.target.value)} spellCheck={false} aria-describedby="preview-html-hint" />
          <p id="preview-html-hint" className="text-xs text-muted-foreground">
            Paste a page&rsquo;s source (in your browser: right-click, View page source, copy). It is read as inert data: scripts are never run
            and the page is never displayed.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => { setHtml(SAMPLE_PAGE_HTML); setUrl(SAMPLE_PAGE_URL) }}>
            Load the sample page
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setHtml('')}>
            Clear
          </Button>
        </div>
      </div>

      <div className="space-y-3" aria-live="polite">
        <h3 className="text-sm font-medium">What the rules find</h3>
        {problem ? <p className="text-sm text-muted-foreground">{problem}</p> : null}
        {output && output.record === null ? (
          <p className="text-sm text-muted-foreground">
            No candidate lead on this page: it has no email, phone, social profile, business data or value from your rules.
          </p>
        ) : null}
        {output?.record ? <RecordDetails record={output.record} /> : null}
        {output?.record && output.record.missing.length > 0 ? (
          <p className="text-xs text-muted-foreground">Missing: {output.record.missing.map((key) => FIELD_LABELS[key]).join(', ')}</p>
        ) : null}
      </div>
    </div>
  )
}
