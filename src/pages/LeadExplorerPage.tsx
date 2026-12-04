import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, CheckCheck, GitMerge, ShieldCheck, Trash2, Users } from 'lucide-react'
import { EmptyState } from '@/components/layout/empty-state'
import { PageContainer, PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmModal } from '@/components/ui/modal'
import { NativeSelect } from '@/components/ui/native-select'
import { FIELD_KEYS, FIELD_LABELS, type FieldKey } from '@/extraction/types'
import { KeywordPanel } from '@/features/leads/keyword-panel'
import { PersistenceNotice } from '@/features/storage/persistence-notice'
import { LeadDetail } from '@/features/leads/lead-detail'
import { LeadTable } from '@/features/leads/lead-table'
import { SuppressionPanel } from '@/features/leads/suppression-panel'
import { countriesOf, DEFAULT_FILTER, filterLeads, SORT_LABELS, sortLeads, summarize, type LeadFilter, type LeadSort } from '@/leads/filter'
import { RELEVANCE_LABELS, REVIEW_LABELS, REVIEW_STATUSES, VERIFICATION_LABELS, VERIFICATION_STATUSES, type RelevanceLabel, type ReviewStatus, type VerificationStatus } from '@/leads/types'
import { formatNumber } from '@/lib/format'
import { useLeadsStore } from '@/store/leads-store'

const PAGE_SIZE = 50

function Stat({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="rounded-xl border bg-card/60 p-4">
      <p className="text-xs font-medium text-muted-foreground uppercase">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{formatNumber(value)}</p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}

export default function LeadExplorerPage() {
  const leads = useLeadsStore((state) => state.leads)
  const totals = useLeadsStore((state) => state.totals)
  const [filter, setFilter] = useState<LeadFilter>(DEFAULT_FILTER)
  const [sort, setSort] = useState<LeadSort>('quality')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [shown, setShown] = useState(PAGE_SIZE)
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'delete' | 'suppress' | 'clear' | null>(null)
  const [message, setMessage] = useState('')

  const summary = useMemo(() => summarize(leads), [leads])
  const countries = useMemo(() => countriesOf(leads), [leads])
  const visible = useMemo(() => sortLeads(filterLeads(leads, filter), sort), [leads, filter, sort])
  const page = visible.slice(0, shown)
  // Selection only ever counts leads that still exist.
  const chosen = useMemo(() => leads.filter((lead) => selected.has(lead.id)).map((lead) => lead.id), [leads, selected])
  const openLead = openId === null ? null : (leads.find((lead) => lead.id === openId) ?? null)
  const actions = useLeadsStore.getState()

  const update = (patch: Partial<LeadFilter>) => {
    setFilter((current) => ({ ...current, ...patch }))
    setShown(PAGE_SIZE)
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll(checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      for (const lead of page) {
        if (checked) next.add(lead.id)
        else next.delete(lead.id)
      }
      return next
    })
  }

  function review(status: ReviewStatus) {
    actions.setReview(chosen, status)
    setMessage(`Marked ${chosen.length} lead(s) as ${REVIEW_LABELS[status].toLowerCase()}.`)
  }

  const filtersActive = JSON.stringify(filter) !== JSON.stringify(DEFAULT_FILTER)

  return (
    <PageContainer>
      <PageHeader
        title="Lead Explorer"
        description="Review, filter, suppress and delete the business leads your crawls found. Duplicates are merged and every lead keeps the pages it came from."
        badges={<Badge variant="muted">{formatNumber(leads.length)} lead{leads.length === 1 ? '' : 's'}</Badge>}
      />

      <PersistenceNotice />
      <p className="text-xs text-muted-foreground">
        A contact detail on a public page is not consent to send someone marketing. Check the rules that apply to you before contacting anyone.
      </p>

      <section aria-label="Lead summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Leads" value={summary.total} hint="After merging duplicates" />
        <Stat label="Relevant" value={summary.relevant} hint="Match your primary keywords" />
        <Stat label="Need review" value={summary.needsReview} hint="Not reviewed yet" />
        <Stat label="Possible duplicates" value={summary.possibleDuplicates} hint="Similar but not merged" />
      </section>
      {totals.added + totals.merged + totals.skippedSuppressed > 0 ? (
        <p className="-mt-4 text-xs text-muted-foreground">
          Since the leads were last cleared: {formatNumber(totals.added)} new, {formatNumber(totals.merged)} merged into existing leads, {formatNumber(totals.skippedSuppressed)} skipped by the do-not-contact list
          {totals.skippedFull > 0 ? `, ${formatNumber(totals.skippedFull)} dropped because the lead limit was reached` : ''}.
        </p>
      ) : null}

      {/* Outside the list card on purpose: it must stay in the page when the last lead is removed. */}
      <p role="status" className="-my-4 min-h-5 text-sm text-muted-foreground">{message}</p>

      {leads.length === 0 ? (
        <EmptyState icon={Users} title="No leads yet" description="Leads appear here as a crawl finds pages with contact or business details. Nothing is collected until you start a crawl of a site you are authorized to crawl.">
          <Button asChild>
            <Link to="/new-crawl">Start a crawl</Link>
          </Button>
        </EmptyState>
      ) : (
        <Card variant="glass">
          <CardContent className="space-y-4 pt-5">
            <div role="search" aria-label="Filter leads" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="lead-search">Search</Label>
                <Input id="lead-search" type="search" value={filter.query} onChange={(event) => update({ query: event.target.value })} placeholder="Name, email, phone, city, website…" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-review">Review</Label>
                <NativeSelect id="f-review" value={filter.review} onChange={(event) => update({ review: event.target.value as LeadFilter['review'] })}>
                  <option value="all">All</option>
                  {REVIEW_STATUSES.map((status) => (
                    <option key={status} value={status}>{REVIEW_LABELS[status]}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-verification">Verification</Label>
                <NativeSelect id="f-verification" value={filter.verification} onChange={(event) => update({ verification: event.target.value as VerificationStatus | 'all' })}>
                  <option value="all">All</option>
                  {VERIFICATION_STATUSES.map((status) => (
                    <option key={status} value={status}>{VERIFICATION_LABELS[status]}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-relevance">Relevance</Label>
                <NativeSelect id="f-relevance" value={filter.relevance} onChange={(event) => update({ relevance: event.target.value as RelevanceLabel | 'all' })}>
                  <option value="all">All</option>
                  {(Object.keys(RELEVANCE_LABELS) as RelevanceLabel[]).map((label) => (
                    <option key={label} value={label}>{RELEVANCE_LABELS[label]}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-quality">Completeness</Label>
                <NativeSelect id="f-quality" value={String(filter.minQuality)} onChange={(event) => update({ minQuality: Number(event.target.value) })}>
                  <option value="0">Any</option>
                  <option value="40">40 or more</option>
                  <option value="70">70 or more</option>
                  <option value="90">90 or more</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-missing">Missing</Label>
                <NativeSelect id="f-missing" value={filter.missing} onChange={(event) => update({ missing: event.target.value as FieldKey | 'any' })}>
                  <option value="any">Anything</option>
                  {FIELD_KEYS.map((key) => (
                    <option key={key} value={key}>{FIELD_LABELS[key]}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-country">Country</Label>
                <NativeSelect id="f-country" value={filter.country} onChange={(event) => update({ country: event.target.value })}>
                  <option value="all">All</option>
                  {countries.map((country) => (
                    <option key={country} value={country}>{country}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-sort">Sort by</Label>
                <NativeSelect id="f-sort" value={sort} onChange={(event) => setSort(event.target.value as LeadSort)}>
                  {(Object.keys(SORT_LABELS) as LeadSort[]).map((key) => (
                    <option key={key} value={key}>{SORT_LABELS[key]}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex items-end gap-3 sm:col-span-2">
                <label className="flex h-10 items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={filter.duplicatesOnly} onChange={(event) => update({ duplicatesOnly: event.target.checked })} />
                  Possible duplicates only
                </label>
                {filtersActive ? (
                  <Button variant="ghost" onClick={() => { setFilter(DEFAULT_FILTER); setShown(PAGE_SIZE) }}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Actions for selected leads">
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {chosen.length === 0 ? 'Select leads to act on them.' : `${chosen.length} selected`}
              </span>
              <Button size="sm" variant="secondary" disabled={chosen.length === 0} onClick={() => review('reviewed')}>
                <CheckCheck aria-hidden="true" /> Mark reviewed
              </Button>
              <Button size="sm" variant="secondary" disabled={chosen.length === 0} onClick={() => review('approved')}>Approve</Button>
              <Button size="sm" variant="secondary" disabled={chosen.length === 0} onClick={() => review('rejected')}>Reject</Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={chosen.length === 0}
                onClick={() => {
                  actions.setVerified(chosen, true)
                  setMessage(`Marked ${chosen.length} lead(s) as verified by you.`)
                }}
              >
                <ShieldCheck aria-hidden="true" /> Verified by me
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={chosen.length < 2}
                onClick={() => {
                  const merged = actions.mergeSelected(chosen)
                  setSelected(new Set())
                  setMessage(merged ? `Merged ${chosen.length} leads into one.` : '')
                }}
              >
                <GitMerge aria-hidden="true" /> Merge
              </Button>
              <Button size="sm" variant="secondary" disabled={chosen.length === 0} onClick={() => setConfirm('suppress')}>
                <Ban aria-hidden="true" /> Suppress
              </Button>
              <Button size="sm" variant="destructive" disabled={chosen.length === 0} onClick={() => setConfirm('delete')}>
                <Trash2 aria-hidden="true" /> Delete
              </Button>
            </div>

            {visible.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No leads match these filters.</p>
            ) : (
              <>
                <LeadTable leads={page} selected={selected} onToggle={toggle} onToggleAll={toggleAll} onOpen={setOpenId} />
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>
                    Showing {formatNumber(page.length)} of {formatNumber(visible.length)}
                    {visible.length !== leads.length ? ` (${formatNumber(leads.length)} in total)` : ''}.
                  </span>
                  {visible.length > shown ? (
                    <Button size="sm" variant="secondary" onClick={() => setShown((count) => count + PAGE_SIZE)}>
                      Show {Math.min(PAGE_SIZE, visible.length - shown)} more
                    </Button>
                  ) : null}
                </div>
              </>
            )}

            <div className="border-t pt-4">
              <Button variant="ghost" className="text-destructive" onClick={() => setConfirm('clear')}>
                <Trash2 aria-hidden="true" /> Delete all {formatNumber(leads.length)} leads
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <KeywordPanel />

      <SuppressionPanel />

      <LeadDetail lead={openLead} allLeads={leads} onClose={() => setOpenId(null)} onOpen={setOpenId} />

      <ConfirmModal
        open={confirm === 'delete'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Delete ${chosen.length} lead(s)?`}
        description="This removes them from this browser. It cannot be undone, and a later crawl can collect them again. To stop that, use Suppress instead."
        confirmLabel="Delete"
        onConfirm={() => {
          const removed = actions.deleteLeads(chosen)
          setSelected(new Set())
          setMessage(`Deleted ${removed} lead(s).`)
        }}
      />
      <ConfirmModal
        open={confirm === 'suppress'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Suppress ${chosen.length} lead(s)?`}
        description="Each lead is deleted and its emails, phone numbers, social profiles and declared website domain are added to the do-not-contact list, so crawls skip them from now on."
        confirmLabel="Suppress and delete"
        onConfirm={() => {
          const outcome = actions.suppressLeads(chosen, 'Suppressed in Lead Explorer')
          setSelected(new Set())
          setMessage(
            `Suppressed ${outcome.leads} lead(s); ${outcome.entries} value(s) added to the list.` +
              (outcome.withoutIdentifiers > 0 ? ` ${outcome.withoutIdentifiers} had no email, phone, profile or website to remember, so they were only deleted.` : ''),
          )
        }}
      />
      <ConfirmModal
        open={confirm === 'clear'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Delete all ${leads.length} leads?`}
        description="Every lead is removed from this browser. The do-not-contact list is kept. This cannot be undone."
        confirmLabel="Delete everything"
        onConfirm={() => {
          actions.clearAll()
          setSelected(new Set())
          setMessage('All leads deleted.')
        }}
      />
    </PageContainer>
  )
}
