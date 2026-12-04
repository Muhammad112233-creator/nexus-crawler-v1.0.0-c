import { useRef, useState } from 'react'
import { Download, FlaskConical, Plus, RotateCcw, Undo2, Upload } from 'lucide-react'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { exampleRules, MAX_IMPORT_BYTES, MAX_RULES, parseRuleSetJson, serializeRuleSet } from '@/extraction/ruleset'
import type { BuiltinToggles, RuleSet } from '@/extraction/types'
import { PreviewPanel } from '@/features/extraction/preview-panel'
import { RuleEditor } from '@/features/extraction/rule-editor'
import { usePreview } from '@/features/extraction/use-preview'
import { useRulesStore } from '@/store/rules-store'

const BUILTINS: Array<{ key: keyof BuiltinToggles; label: string; description: string }> = [
  { key: 'emails', label: 'Email addresses', description: 'mailto: links and addresses written in the visible text. Script and style text is never read.' },
  { key: 'phones', label: 'Phone numbers', description: 'tel: links and numbers in the visible text (7 to 15 digits). Dates and long ids are ignored.' },
  { key: 'social', label: 'Social profiles', description: 'Public profile links on Facebook, Instagram, LinkedIn, X, YouTube, TikTok, Pinterest and Reddit. Share buttons and post links are ignored.' },
  { key: 'jsonLd', label: 'Structured business data', description: 'schema.org data (JSON-LD) for businesses and organisations. Entries about individual people are ignored.' },
  { key: 'meta', label: 'Page title and description', description: 'Used only as a fallback for the name and description.' },
]

export default function ExtractionRulesPage() {
  const ruleSet = useRulesStore((state) => state.ruleSet)
  const { setBuiltin, addRule, addRules, updateRule, removeRule, moveRule, setRuleSet, reset, rename } = useRulesStore.getState()
  const preview = usePreview(ruleSet)
  const [message, setMessage] = useState<{ kind: 'info' | 'error'; text: string } | null>(null)
  const [undo, setUndo] = useState<RuleSet | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const diagnostics = new Map(preview.output?.diagnostics.map((item) => [item.ruleId, item]))

  function withUndo(action: () => void) {
    setUndo(useRulesStore.getState().ruleSet)
    action()
  }

  function exportRules() {
    const blob = new Blob([serializeRuleSet(ruleSet)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'nexus-extraction-rules.json'
    link.click()
    URL.revokeObjectURL(url)
    setMessage({ kind: 'info', text: 'Rules exported as nexus-extraction-rules.json.' })
  }

  async function importRules(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_IMPORT_BYTES) {
      setMessage({ kind: 'error', text: 'That file is too large to be a rule set.' })
      return
    }
    const result = parseRuleSetJson(await file.text())
    if (!result.ok) {
      setMessage({ kind: 'error', text: result.errors.join(' ') })
      return
    }
    withUndo(() => setRuleSet(result.ruleSet))
    const extra = result.warnings.length > 0 ? ` ${result.warnings.join(' ')}` : ''
    setMessage({ kind: 'info', text: `Imported ${result.ruleSet.rules.length} rule(s). Your previous rules were replaced; use Undo to bring them back.${extra}` })
  }

  return (
    <PageContainer>
      <PageHeader
        title="Extraction Rules"
        description="Decide what to read from each crawled page. Built-in extractors cover the common places; add CSS-selector rules for anything specific."
        actions={
          <>
            <Button variant="secondary" onClick={exportRules}>
              <Download aria-hidden="true" /> Export
            </Button>
            <Button variant="secondary" onClick={() => fileInput.current?.click()}>
              <Upload aria-hidden="true" /> Import
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              tabIndex={-1}
              aria-label="Import a rule set JSON file"
              onChange={(event) => {
                void importRules(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </>
        }
      />

      <div aria-live="polite" role="status" className={message ? undefined : 'sr-only'}>
        {message ? (
          <Card className={message.kind === 'error' ? 'border-destructive/50' : 'border-primary/30'}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <p className={message.kind === 'error' ? 'text-destructive' : undefined}>{message.text}</p>
              {undo ? (
                <Button size="sm" variant="secondary" onClick={() => { setRuleSet(undo); setUndo(null); setMessage({ kind: 'info', text: 'Restored your previous rules.' }) }}>
                  <Undo2 aria-hidden="true" /> Undo
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Built-in extractors</CardTitle>
          <CardDescription>
            These run on every fetched page. Finding a public email or phone number does not mean the person agreed to be contacted for marketing:
            check the law that applies to you before you use it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-4 sm:grid-cols-2">
            {BUILTINS.map(({ key, label, description }) => (
              <li key={key} className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor={`builtin-${key}`}>{label}</Label>
                  <p id={`builtin-${key}-hint`} className="text-xs text-muted-foreground">{description}</p>
                </div>
                <Switch id={`builtin-${key}`} checked={ruleSet.builtins[key]} onCheckedChange={(value) => setBuiltin(key, value)} aria-describedby={`builtin-${key}-hint`} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Your rules</CardTitle>
          <CardDescription>
            Each rule reads one value with a CSS selector. Rules run first and win over built-in extractors. Maximum {MAX_RULES} rules. The rules in force when a crawl
            starts are used for the whole crawl.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {ruleSet.rules.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
              No rules yet. The built-in extractors still run. Add a rule, or insert examples that fit the local test site.
            </p>
          ) : (
            <ol className="space-y-4" aria-label="Extraction rules">
              {ruleSet.rules.map((rule, index) => (
                <RuleEditor
                  key={rule.id}
                  rule={rule}
                  index={index}
                  count={ruleSet.rules.length}
                  diagnostic={diagnostics.get(rule.id)}
                  onChange={(patch) => updateRule(rule.id, patch)}
                  onMove={(direction) => moveRule(rule.id, direction)}
                  onRemove={() => withUndo(() => removeRule(rule.id))}
                />
              ))}
            </ol>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { addRule({ selector: '', label: `Rule ${ruleSet.rules.length + 1}` }) }} disabled={ruleSet.rules.length >= MAX_RULES}>
              <Plus aria-hidden="true" /> Add rule
            </Button>
            <Button variant="secondary" onClick={() => addRules(exampleRules())} disabled={ruleSet.rules.length + 3 > MAX_RULES}>
              <FlaskConical aria-hidden="true" /> Add example rules
            </Button>
            <Button variant="ghost" onClick={() => withUndo(reset)}>
              <RotateCcw aria-hidden="true" /> Reset everything
            </Button>
            {undo && !message ? (
              <Button variant="ghost" onClick={() => { setRuleSet(undo); setUndo(null) }}>
                <Undo2 aria-hidden="true" /> Undo
              </Button>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ruleset-name">Rule set name</Label>
            <input
              id="ruleset-name"
              className="h-10 w-full max-w-sm rounded-lg border border-input bg-background/60 px-3 text-sm"
              value={ruleSet.name}
              maxLength={80}
              onChange={(event) => rename(event.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card variant="glass">
        <CardHeader>
          <CardTitle>Live preview</CardTitle>
          <CardDescription>Test your rules on any page&rsquo;s HTML before crawling. Results update as you type.</CardDescription>
        </CardHeader>
        <CardContent>
          <PreviewPanel preview={preview} />
        </CardContent>
      </Card>
    </PageContainer>
  )
}
