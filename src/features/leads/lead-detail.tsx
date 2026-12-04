import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { RelevanceBadge, VerificationBadge } from '@/features/leads/badges'
import { FIELD_LABELS } from '@/extraction/types'
import { MAX_NOTE_LENGTH, REVIEW_LABELS, REVIEW_STATUSES, type Lead, type ReviewStatus } from '@/leads/types'
import { useLeadsStore } from '@/store/leads-store'

const when = (time: number): string => new Date(time).toLocaleString()

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-xs font-medium text-muted-foreground uppercase sm:pt-0.5">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  )
}

const dash = <span className="text-muted-foreground">–</span>

interface Props {
  lead: Lead | null
  allLeads: readonly Lead[]
  onClose: () => void
  onOpen: (id: string) => void
}

export function LeadDetail({ lead, allLeads, onClose, onOpen }: Props) {
  return (
    <Modal
      open={lead !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={lead ? (lead.name ?? 'Unnamed lead') : 'Lead'}
      description="Everything collected for this lead, where it came from, and your own decisions."
    >
      {lead ? <Body key={lead.id} lead={lead} allLeads={allLeads} onOpen={onOpen} /> : null}
    </Modal>
  )
}

function Body({ lead, allLeads, onOpen }: { lead: Lead; allLeads: readonly Lead[]; onOpen: (id: string) => void }) {
  const { setReview, setVerified, setNotes } = useLeadsStore.getState()
  const [notes, setNotesText] = useState(lead.notes)
  const [consent, setConsent] = useState(lead.consentNote)
  const [saved, setSaved] = useState(false)
  const duplicates = lead.possibleDuplicates.map((id) => allLeads.find((other) => other.id === id)).filter((other): other is Lead => other !== undefined)
  const dirty = notes !== lead.notes || consent !== lead.consentNote

  return (
    <div className="space-y-5">
      <dl className="space-y-3">
        <Row label="Website">
          {lead.website ? (
            <>
              <span className="break-all">{lead.website}</span>
              {lead.websiteInferred ? <span className="text-xs text-muted-foreground"> (the page address; the page did not declare a website)</span> : null}
            </>
          ) : (
            dash
          )}
        </Row>
        <Row label="Emails">{lead.emails.length === 0 ? dash : lead.emails.map((email) => <p key={email} className="break-all">{email}</p>)}</Row>
        <Row label="Phones">{lead.phones.length === 0 ? dash : lead.phones.map((phone) => <p key={phone}>{phone}</p>)}</Row>
        <Row label="Social profiles">
          {lead.socials.length === 0
            ? dash
            : lead.socials.map((social) => (
                <p key={social.url}>
                  <a href={social.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-6 items-center break-all text-primary underline-offset-2 hover:underline">
                    {social.platform}: {social.url}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </p>
              ))}
        </Row>
        <Row label="Place">{[lead.city, lead.country].filter(Boolean).join(', ') || dash}</Row>
        <Row label="Industry">{lead.industry ?? dash}</Row>
        <Row label="Description">{lead.description ?? dash}</Row>
        {Object.entries(lead.custom).map(([column, values]) => (
          <Row key={column} label={column}>{values.join('; ')}</Row>
        ))}
      </dl>

      <section aria-label="Scores and checks" className="space-y-2 rounded-lg border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium tabular-nums">Completeness {lead.quality} / 100</span>
          <RelevanceBadge relevance={lead.relevance} />
          <VerificationBadge status={lead.verification} />
        </div>
        <p className="text-xs text-muted-foreground">
          {lead.missing.length === 0 ? 'Nothing is missing.' : `Missing: ${lead.missing.map((key) => FIELD_LABELS[key]).join(', ')}.`}
          {lead.relevance.matched.length > 0 ? ` Matched keywords: ${lead.relevance.matched.join(', ')}.` : ''}
          {lead.relevance.excludedBy.length > 0 ? ` Excluded by: ${lead.relevance.excludedBy.join(', ')}.` : ''}
        </p>
        <p className="text-xs text-muted-foreground">
          “Format-checked only” means an email or number looked valid. No email was sent and no number was called, so it may still be wrong or out of date.
        </p>
      </section>

      <section aria-label="Sources" className="space-y-2">
        <h3 className="text-sm font-semibold">Where this was found</h3>
        <ul className="space-y-1 text-sm">
          {lead.sources.map((source) => (
            <li key={source.url} className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-3">
              <span className="font-mono text-xs break-all">{source.url}</span>
              <span className="text-xs whitespace-nowrap text-muted-foreground">{when(source.foundAt)}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">First seen {when(lead.firstSeenAt)}. Last seen {when(lead.lastSeenAt)}.</p>
      </section>

      {duplicates.length > 0 ? (
        <section aria-label="Possible duplicates" className="space-y-2 rounded-lg border border-warning/40 p-3">
          <h3 className="text-sm font-semibold">Possible duplicates</h3>
          <p className="text-xs text-muted-foreground">
            These share a contact detail with this lead but have a clearly different name, so they were not merged. If they are the same business, select both in the table and use Merge.
          </p>
          <ul className="space-y-1 text-sm">
            {duplicates.map((other) => (
              <li key={other.id}>
                <Button variant="link" onClick={() => onOpen(other.id)}>
                  {other.name ?? other.emails[0] ?? other.sources[0]?.url ?? 'Unnamed lead'}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Your decisions" className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="lead-review">Review status</Label>
            <NativeSelect id="lead-review" value={lead.review} onChange={(event) => setReview([lead.id], event.target.value as ReviewStatus)}>
              {REVIEW_STATUSES.map((status) => (
                <option key={status} value={status}>{REVIEW_LABELS[status]}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex items-end">
            {lead.verification === 'manually-verified' ? (
              <Button variant="secondary" onClick={() => setVerified([lead.id], false)}>Remove my verification</Button>
            ) : (
              <Button variant="secondary" onClick={() => setVerified([lead.id], true)}>Mark as verified by me</Button>
            )}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lead-notes">Notes</Label>
          <Textarea id="lead-notes" rows={3} maxLength={MAX_NOTE_LENGTH} value={notes} onChange={(event) => { setNotesText(event.target.value); setSaved(false) }} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lead-consent">Consent evidence</Label>
          <Textarea id="lead-consent" rows={2} maxLength={MAX_NOTE_LENGTH} value={consent} onChange={(event) => { setConsent(event.target.value); setSaved(false) }} placeholder="Empty: no consent is recorded" />
          <p className="text-xs text-muted-foreground">
            Contact details on a public page are not consent to send marketing. Write evidence here only if you have it, for example a signed-up form or a reply. Empty means none is recorded.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            disabled={!dirty}
            onClick={() => {
              setNotes(lead.id, { notes, consentNote: consent })
              setSaved(true)
            }}
          >
            Save notes
          </Button>
          <span role="status" className="text-xs text-muted-foreground">{saved ? 'Saved.' : ''}</span>
        </div>
      </section>
    </div>
  )
}
