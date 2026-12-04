import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { MAX_KEYWORDS_PER_LIST, parseKeywordList } from '@/leads/keywords'
import { useLeadSettingsStore } from '@/store/lead-settings-store'

const FIELDS = [
  { key: 'primary', label: 'Primary keywords', hint: 'Core terms. One match makes a lead relevant.' },
  { key: 'secondary', label: 'Secondary keywords', hint: 'Supporting terms. They add to the score but cannot make a lead relevant alone.' },
  { key: 'exact', label: 'Exact phrases', hint: 'Must appear word for word, for example “real estate agency”.' },
  { key: 'negative', label: 'Negative keywords', hint: 'Any match marks the lead as excluded.' },
] as const

export function KeywordPanel() {
  const keywords = useLeadSettingsStore((state) => state.keywords)
  const callingCode = useLeadSettingsStore((state) => state.callingCode)
  const [text, setText] = useState(() => ({
    primary: keywords.primary.join('\n'),
    secondary: keywords.secondary.join('\n'),
    exact: keywords.exact.join('\n'),
    negative: keywords.negative.join('\n'),
  }))
  const [code, setCode] = useState(callingCode)
  const [saved, setSaved] = useState(false)

  function save() {
    const { setKeywords, setCallingCode } = useLeadSettingsStore.getState()
    setKeywords({
      primary: parseKeywordList(text.primary),
      secondary: parseKeywordList(text.secondary),
      exact: parseKeywordList(text.exact),
      negative: parseKeywordList(text.negative),
    })
    setCallingCode(code)
    // Show what was actually kept, so a trimmed or rejected value is visible.
    const kept = useLeadSettingsStore.getState()
    setText({ primary: kept.keywords.primary.join('\n'), secondary: kept.keywords.secondary.join('\n'), exact: kept.keywords.exact.join('\n'), negative: kept.keywords.negative.join('\n') })
    setCode(kept.callingCode)
    setSaved(true)
  }

  return (
    <Card variant="glass">
      <CardHeader>
        <CardTitle>Keywords and phone format</CardTitle>
        <CardDescription>
          Keywords score the leads you have already collected; they never change what is crawled. One per line, up to {MAX_KEYWORDS_PER_LIST} each. Saving re-scores every lead.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label htmlFor={`kw-${field.key}`}>{field.label}</Label>
              <Textarea
                id={`kw-${field.key}`}
                rows={4}
                value={text[field.key]}
                aria-describedby={`kw-${field.key}-hint`}
                onChange={(event) => {
                  setText((current) => ({ ...current, [field.key]: event.target.value }))
                  setSaved(false)
                }}
              />
              <p id={`kw-${field.key}-hint`} className="text-xs text-muted-foreground">{field.hint}</p>
            </div>
          ))}
        </div>
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="calling-code">Default country calling code</Label>
          <Input id="calling-code" inputMode="numeric" placeholder="for example 92" value={code} aria-describedby="calling-code-hint" onChange={(event) => { setCode(event.target.value); setSaved(false) }} />
          <p id="calling-code-hint" className="text-xs text-muted-foreground">
            Lets “042 3555 0100” and “+92 42 3555 0100” count as one number. Applies to leads found after you save it. Without it, numbers written without “+” only match each other.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={save}>Save and re-score</Button>
          <span role="status" className="text-sm text-muted-foreground">{saved ? 'Saved. All leads were re-scored.' : ''}</span>
        </div>
      </CardContent>
    </Card>
  )
}
