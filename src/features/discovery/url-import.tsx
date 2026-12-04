import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, FileUp, Rocket } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { extractUrls, MAX_LISTED_URLS, MAX_URL_LIST_CHARS, type UrlListResult } from '@/discovery/url-list'
import { DEFAULT_FORM_VALUES } from '@/features/new-crawl/form'
import { formatNumber } from '@/lib/format'
import { useCrawlDraftStore } from '@/store/crawl-draft-store'
import { useDiscoveryStore } from '@/store/discovery-store'

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.readAsText(file)
  })
}

/**
 * Bring your own addresses: pasted text or a .txt, .csv or .json file. The app picks out the web addresses and
 * splits them: ordinary sites can go to New Crawl; social-platform addresses are kept for you to open yourself.
 */
export function UrlImport() {
  const [text, setText] = useState('')
  const [result, setResult] = useState<UrlListResult | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  function analyse(value: string) {
    setError('')
    setResult(extractUrls(value))
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_URL_LIST_CHARS) {
      setError('That file is larger than 1 MB. Use a shorter list.')
      return
    }
    try {
      const content = await readFile(file)
      setText(content.slice(0, MAX_URL_LIST_CHARS))
      analyse(content)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The file could not be read.')
    }
  }

  function sendToCrawl() {
    if (!result || result.crawlable.length === 0) return
    const brief = useDiscoveryStore.getState().draft
    // The permission confirmation is never carried over: it has to be given again on New Crawl.
    useCrawlDraftStore.getState().update({
      ...DEFAULT_FORM_VALUES,
      seedsText: result.crawlable.join('\n'),
      maxDepth: String(brief.maxDepth),
      maxPages: String(brief.maxResults),
      requestDelayMs: String(brief.requestDelayMs),
      authorized: false,
    })
    void navigate('/new-crawl')
  }

  return (
    <Card variant="glass">
      <CardHeader>
        <CardTitle>Bring your own addresses</CardTitle>
        <CardDescription>Paste web addresses, or load a .txt, .csv or .json list such as an open dataset. Each address must start with http:// or https://.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="url-list">Addresses</Label>
          <Textarea id="url-list" rows={5} value={text} onChange={(event) => setText(event.target.value)} placeholder="https://example.com/about" className="font-mono text-xs" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => analyse(text)} disabled={text.trim() === ''}>Find addresses</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            <FileUp aria-hidden="true" /> Load a file
          </Button>
          <input ref={fileRef} type="file" accept=".txt,.csv,.json,text/plain,text/csv,application/json" className="sr-only" tabIndex={-1} aria-label="Load addresses from a file" onChange={(event) => void onFile(event.target.files?.[0])} />
        </div>
        <p role="status" className="text-sm text-destructive">{error}</p>

        {result ? (
          <div className="space-y-3 rounded-lg border bg-card/60 p-3 text-sm" aria-label="Addresses found">
            <p>
              <strong>{formatNumber(result.crawlable.length)}</strong> address{result.crawlable.length === 1 ? '' : 'es'} can go to New Crawl
              {result.openYourself.length > 0 ? `, ${formatNumber(result.openYourself.length)} on social platforms are kept for you to open yourself` : ''}
              {result.rejected > 0 ? `, ${formatNumber(result.rejected)} were not web addresses and were ignored` : ''}
              {result.dropped > 0 ? `, ${formatNumber(result.dropped)} more were left out (limit ${MAX_LISTED_URLS})` : ''}.
            </p>
            <p className="text-xs text-muted-foreground">
              Sending addresses does not start a crawl. On New Crawl you confirm you are authorized, and the crawler still obeys robots.txt and the browser still blocks sites that do not allow it (CORS).
            </p>
            {result.openYourself.length > 0 ? (
              <ul className="space-y-1" aria-label="Social addresses to open yourself">
                {result.openYourself.slice(0, 20).map((item) => (
                  <li key={item.url} className="flex items-center gap-2 text-xs">
                    <span className="w-20 shrink-0 text-muted-foreground">{item.label}</span>
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 text-primary hover:underline">
                      <span className="truncate">{item.url}</span> <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            <Button onClick={sendToCrawl} disabled={result.crawlable.length === 0}>
              <Rocket aria-hidden="true" /> Send {formatNumber(result.crawlable.length)} to New Crawl
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
