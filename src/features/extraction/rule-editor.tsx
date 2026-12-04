import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { validateSelector } from '@/extraction/selector'
import { FIELD_KEYS, FIELD_LABELS, type ExtractionRule, type RuleDiagnostic, type RuleTarget, type Transform, type ValueSource } from '@/extraction/types'

interface RuleEditorProps {
  rule: ExtractionRule
  index: number
  count: number
  diagnostic: RuleDiagnostic | undefined
  onChange: (patch: Partial<ExtractionRule>) => void
  onMove: (direction: -1 | 1) => void
  onRemove: () => void
}

const TRANSFORMS: Array<{ value: Transform; label: string }> = [
  { value: 'collapse-space', label: 'Tidy spaces' },
  { value: 'lowercase', label: 'Tidy spaces and lower-case' },
  { value: 'none', label: 'Tidy spaces only (no change)' },
]

export function RuleEditor({ rule, index, count, diagnostic, onChange, onMove, onRemove }: RuleEditorProps) {
  const check = validateSelector(rule.selector)
  const id = (name: string) => `${rule.id}-${name}`
  const selectorError = !check.ok && (rule.selector.trim() !== '' || rule.enabled) ? check.error : null

  return (
    <li className="space-y-4 rounded-xl border border-border bg-card/60 p-4" aria-label={`Rule ${index + 1}: ${rule.label}`}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[10rem] flex-1 space-y-1.5">
          <Label htmlFor={id('label')}>Rule name</Label>
          <Input id={id('label')} value={rule.label} maxLength={80} onChange={(event) => onChange({ label: event.target.value })} />
        </div>
        <div className="flex items-center gap-2 pb-2">
          <Switch id={id('enabled')} checked={rule.enabled} onCheckedChange={(enabled) => onChange({ enabled })} />
          <Label htmlFor={id('enabled')}>Enabled</Label>
        </div>
        <div className="flex gap-1 pb-0.5">
          <Button type="button" variant="ghost" size="icon" aria-label={`Move rule ${index + 1} up`} disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`Move rule ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`Delete rule ${index + 1}`} onClick={onRemove}>
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor={id('target')}>Fill this field</Label>
          <NativeSelect id={id('target')} value={rule.target} onChange={(event) => onChange({ target: event.target.value as RuleTarget })}>
            {FIELD_KEYS.map((key) => (
              <option key={key} value={key}>
                {FIELD_LABELS[key]}
              </option>
            ))}
            <option value="custom">Custom column…</option>
          </NativeSelect>
        </div>

        {rule.target === 'custom' ? (
          <div className="space-y-1.5">
            <Label htmlFor={id('custom')}>Column name</Label>
            <Input id={id('custom')} value={rule.customName} maxLength={60} onChange={(event) => onChange({ customName: event.target.value })} />
          </div>
        ) : null}

        <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
          <Label htmlFor={id('selector')}>CSS selector</Label>
          <Input
            id={id('selector')}
            className="font-mono"
            value={rule.selector}
            spellCheck={false}
            autoComplete="off"
            placeholder='a[href^="tel:"]'
            maxLength={300}
            aria-invalid={selectorError !== null}
            aria-describedby={selectorError ? id('selector-error') : undefined}
            onChange={(event) => onChange({ selector: event.target.value })}
          />
          {selectorError ? (
            <p id={id('selector-error')} role="alert" className="text-xs text-destructive">
              {selectorError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={id('source')}>Read the</Label>
          <NativeSelect id={id('source')} value={rule.source} onChange={(event) => onChange({ source: event.target.value as ValueSource })}>
            <option value="text">Text of the element</option>
            <option value="attribute">An attribute</option>
          </NativeSelect>
        </div>

        {rule.source === 'attribute' ? (
          <div className="space-y-1.5">
            <Label htmlFor={id('attribute')}>Attribute name</Label>
            <Input id={id('attribute')} className="font-mono" value={rule.attribute} maxLength={40} placeholder="href" onChange={(event) => onChange({ attribute: event.target.value })} />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor={id('transform')}>Clean-up</Label>
          <NativeSelect id={id('transform')} value={rule.transform} onChange={(event) => onChange({ transform: event.target.value as Transform })}>
            {TRANSFORMS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div className="flex items-center gap-2 self-end pb-2">
          <Switch id={id('multiple')} checked={rule.multiple} onCheckedChange={(multiple) => onChange({ multiple })} />
          <Label htmlFor={id('multiple')}>Read every match (up to 20)</Label>
        </div>
      </div>

      {diagnostic ? (
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" aria-live="polite">
          <span>Preview:</span>
          {diagnostic.error ? (
            <Badge variant="destructive">{diagnostic.error}</Badge>
          ) : (
            <>
              <Badge variant={diagnostic.values > 0 ? 'success' : 'warning'}>
                {diagnostic.matched} matched, {diagnostic.values} accepted
              </Badge>
              {diagnostic.sample ? <span className="font-mono">{diagnostic.sample}</span> : null}
            </>
          )}
        </p>
      ) : null}
    </li>
  )
}
