import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import type { SuppressionKind } from '@/leads/types'
import { useLeadsStore } from '@/store/leads-store'

const KIND_LABELS: Record<SuppressionKind, string> = { email: 'Email address', phone: 'Phone number', domain: 'Domain', social: 'Social profile URL' }

export function SuppressionPanel() {
  const suppressions = useLeadsStore((state) => state.suppressions)
  const [kind, setKind] = useState<SuppressionKind>('email')
  const [value, setValue] = useState('')
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)

  function add() {
    const result = useLeadsStore.getState().addSuppression(kind, value, 'Added by you')
    if (!result.ok) {
      setMessage({ error: true, text: `That is not a valid ${KIND_LABELS[kind].toLowerCase()}, or the list is full.` })
      return
    }
    setValue('')
    setMessage({ error: false, text: result.removedLeads > 0 ? `Added. ${result.removedLeads} matching lead(s) were removed.` : 'Added.' })
  }

  return (
    <Card variant="glass">
      <CardHeader>
        <CardTitle>Do-not-contact list</CardTitle>
        <CardDescription>
          Anything on this list is skipped when a crawl finds it again, so deleting a lead does not bring it back later. Use it for people who asked not to be contacted.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault()
            add()
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="sup-kind">Type</Label>
            <NativeSelect id="sup-kind" value={kind} onChange={(event) => setKind(event.target.value as SuppressionKind)}>
              {(Object.keys(KIND_LABELS) as SuppressionKind[]).map((item) => (
                <option key={item} value={item}>{KIND_LABELS[item]}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-value">Value</Label>
            <Input id="sup-value" value={value} onChange={(event) => setValue(event.target.value)} placeholder={kind === 'domain' ? 'example.com' : kind === 'email' ? 'name@example.com' : ''} />
          </div>
          <Button type="submit" disabled={value.trim() === ''}>Add to list</Button>
        </form>
        <p role="status" className={message?.error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{message?.text ?? ''}</p>

        {suppressions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing on the list yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border text-sm" aria-label="Suppressed values">
            {suppressions.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  <span className="text-xs text-muted-foreground uppercase">{KIND_LABELS[entry.kind]}</span>
                  <span className="block font-mono text-xs break-all">{entry.value}</span>
                </span>
                <Button variant="ghost" size="icon" aria-label={`Remove ${entry.value} from the list`} onClick={() => useLeadsStore.getState().removeSuppression(entry.id)}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
