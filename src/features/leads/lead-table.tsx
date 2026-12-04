import { Badge } from '@/components/ui/badge'
import { RelevanceBadge, ReviewBadge, VerificationBadge } from '@/features/leads/badges'
import type { Lead } from '@/leads/types'

interface LeadTableProps {
  leads: Lead[]
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (checked: boolean) => void
  onOpen: (id: string) => void
}

/** Every value is rendered as text. Nothing from a crawled page is ever inserted as HTML. */
export function LeadTable({ leads, selected, onToggle, onToggleAll, onOpen }: LeadTableProps) {
  const allSelected = leads.length > 0 && leads.every((lead) => selected.has(lead.id))
  const someSelected = leads.some((lead) => selected.has(lead.id))
  return (
    <div className="relative overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[820px] text-left text-sm">
        <caption className="sr-only">Collected leads</caption>
        <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="w-10 px-3 py-2">
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-primary)]"
                aria-label="Select all leads shown"
                checked={allSelected}
                ref={(element) => {
                  if (element) element.indeterminate = !allSelected && someSelected
                }}
                onChange={(event) => onToggleAll(event.target.checked)}
              />
            </th>
            <th scope="col" className="px-3 py-2 font-medium">Business</th>
            <th scope="col" className="px-3 py-2 font-medium">Contact</th>
            <th scope="col" className="px-3 py-2 font-medium">Score</th>
            <th scope="col" className="px-3 py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {leads.map((lead) => {
            const place = [lead.city, lead.country].filter(Boolean).join(', ')
            const label = lead.name ?? lead.emails[0] ?? lead.phones[0] ?? lead.sources[0]?.url ?? 'Unnamed lead'
            return (
              <tr key={lead.id} className="align-top hover:bg-muted/40" aria-selected={selected.has(lead.id)}>
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--color-primary)]"
                    aria-label={`Select ${label}`}
                    checked={selected.has(lead.id)}
                    onChange={() => onToggle(lead.id)}
                  />
                </td>
                <td className="max-w-[18rem] px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onOpen(lead.id)}
                    className="block max-w-full truncate rounded text-left font-medium text-primary underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-ring"
                    aria-label={`Open details for ${label}`}
                  >
                    {lead.name ?? <span className="text-muted-foreground">No name found</span>}
                  </button>
                  {lead.industry ? <p className="truncate text-xs text-muted-foreground">{lead.industry}</p> : null}
                  {place ? <p className="truncate text-xs text-muted-foreground">{place}</p> : null}
                  <p className="truncate font-mono text-xs text-muted-foreground" title={lead.sources[0]?.url}>
                    {lead.sources.length === 1 ? '1 source' : `${lead.sources.length} sources`}
                  </p>
                </td>
                <td className="px-3 py-2">
                  {lead.emails.length === 0 && lead.phones.length === 0 ? <span className="text-muted-foreground">–</span> : null}
                  {lead.emails.slice(0, 2).map((email) => (
                    <p key={email} className="break-all">{email}</p>
                  ))}
                  {lead.phones.slice(0, 2).map((phone) => (
                    <p key={phone}>{phone}</p>
                  ))}
                  {lead.emails.length + lead.phones.length > 4 ? <p className="text-xs text-muted-foreground">and more</p> : null}
                </td>
                <td className="px-3 py-2">
                  <p className="font-medium tabular-nums" title="How much of the useful contact data is present. It does not say the data is correct.">
                    {lead.quality}
                    <span className="text-xs font-normal text-muted-foreground"> / 100 complete</span>
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <RelevanceBadge relevance={lead.relevance} />
                  </div>
                  {lead.relevance.matched.length > 0 ? (
                    <p className="mt-1 max-w-[12rem] truncate text-xs text-muted-foreground">Matched: {lead.relevance.matched.join(', ')}</p>
                  ) : null}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    <ReviewBadge status={lead.review} />
                    <VerificationBadge status={lead.verification} />
                    {lead.possibleDuplicates.length > 0 ? <Badge variant="warning">Possible duplicate</Badge> : null}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
