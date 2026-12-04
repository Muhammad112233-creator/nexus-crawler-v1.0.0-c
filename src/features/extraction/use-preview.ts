import { useDeferredValue, useMemo, useState } from 'react'
import { extractFromDocument } from '@/extraction/extract'
import { normalizeWebUrl } from '@/extraction/normalize'
import type { ExtractionOutput, RuleSet } from '@/extraction/types'
import { SAMPLE_PAGE_HTML, SAMPLE_PAGE_URL } from '@/features/extraction/sample-page'

export const MAX_PREVIEW_HTML = 300_000

export interface Preview {
  html: string
  setHtml: (html: string) => void
  url: string
  setUrl: (url: string) => void
  output: ExtractionOutput | null
  /** Why there is no output, when there is none. */
  problem: string | null
}

/**
 * Runs the current rules against pasted HTML. The HTML is parsed with DOMParser into a detached,
 * inert document: scripts never run and nothing is shown as markup, only the extracted strings.
 */
export function usePreview(ruleSet: RuleSet): Preview {
  const [html, setHtml] = useState(SAMPLE_PAGE_HTML)
  const [url, setUrl] = useState(SAMPLE_PAGE_URL)
  const deferredHtml = useDeferredValue(html)

  const { output, problem } = useMemo(() => {
    if (deferredHtml.trim() === '') return { output: null, problem: 'Paste some page HTML to see what the rules find.' }
    if (deferredHtml.length > MAX_PREVIEW_HTML) return { output: null, problem: `The sample is too large for the preview (limit ${MAX_PREVIEW_HTML.toLocaleString('en-US')} characters).` }
    const pageUrl = normalizeWebUrl(url)
    if (pageUrl === null) return { output: null, problem: 'Enter the page address as a full http or https URL, so relative links can be resolved.' }
    const doc = new DOMParser().parseFromString(deferredHtml, 'text/html')
    return { output: extractFromDocument(doc, pageUrl, ruleSet, Date.now()), problem: null }
  }, [deferredHtml, url, ruleSet])

  return { html, setHtml, url, setUrl, output, problem }
}
