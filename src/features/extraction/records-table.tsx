import { Badge } from '@/components/ui/badge'
import type { ExtractedRecord, Provenance, Sourced } from '@/extraction/types'
import { FIELD_LABELS } from '@/extraction/types'
import { formatNumber } from '@/lib/format'

const VISIBLE_ROWS = 100

const PROVENANCE_LABEL: Record<Provenance, string> = {
  rule: 'your rule',
  mailto: 'mailto link',
  tel: 'tel link',
  text: 'page text',
  'json-ld': 'structured data',
  meta: 'page meta',
  link: 'page link',
  'page-url': 'page address',
}

function Source({ item }: { item: Sourced<unknown> }) {
  return (
    <span className="ml-1.5 text-[11px] whitespace-nowrap text-muted-foreground">
      ({item.from === 'rule' && item.rule ? `rule: ${item.rule}` : PROVENANCE_LABEL[item.from]})
    </span>
  )
}

/** Values are plain strings from the extractor and are only ever rendered as text, never as HTML. */
export function RecordsTable({ records }: { records: ExtractedRecord[] }) {
  if (records.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No candidate leads yet. A page becomes a candidate when it has an email, phone, social profile, business data or a value from one of your rules.
      </p>
    )
  }
  const rows = records.slice(0, VISIBLE_ROWS)
  return (
    <div className="space-y-2">
      <div className="relative overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[760px] text-left text-sm">
          <caption className="sr-only">Candidate leads extracted from crawled pages, newest first</caption>
          <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Business</th>
              <th scope="col" className="px-3 py-2 font-medium">Contact</th>
              <th scope="col" className="px-3 py-2 font-medium">Social</th>
              <th scope="col" className="px-3 py-2 font-medium">Place</th>
              <th scope="col" className="px-3 py-2 font-medium">Missing</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((record) => {
              const { fields } = record
              const place = [fields.city?.value, fields.country?.value].filter(Boolean).join(', ')
              const customEntries = Object.entries(record.custom)
              return (
                <tr key={record.id} className="align-top hover:bg-muted/40">
                  <td className="max-w-[16rem] px-3 py-2">
                    <p className="truncate font-medium">{fields.name ? fields.name.value : <span className="text-muted-foreground">No name found</span>}</p>
                    {fields.industry ? <p className="text-xs text-muted-foreground">{fields.industry.value}</p> : null}
                    <p className="truncate font-mono text-xs text-muted-foreground" title={record.sourceUrl}>
                      Found on {record.sourceUrl}
                    </p>
                    {customEntries.map(([column, values]) => (
                      <p key={column} className="text-xs text-muted-foreground">
                        {column}: {values.join('; ')}
                      </p>
                    ))}
                  </td>
                  <td className="px-3 py-2">
                    {fields.emails.length === 0 && fields.phones.length === 0 ? <span className="text-muted-foreground">–</span> : null}
                    {fields.emails.map((email) => (
                      <p key={email.value}>
                        <span className="break-all">{email.value}</span>
                        <Source item={email} />
                      </p>
                    ))}
                    {fields.phones.map((phone) => (
                      <p key={phone.value}>
                        {phone.value}
                        <Source item={phone} />
                      </p>
                    ))}
                  </td>
                  <td className="px-3 py-2">
                    {fields.socials.length === 0 ? <span className="text-muted-foreground">–</span> : null}
                    <ul className="space-y-0.5">
                      {fields.socials.map((social) => (
                        <li key={social.value.url}>
                          <a
                            href={social.value.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="inline-flex min-h-6 items-center text-primary underline-offset-2 hover:underline focus-visible:underline"
                          >
                            {social.value.platform}
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-3 py-2">{place || <span className="text-muted-foreground">–</span>}</td>
                  <td className="px-3 py-2">
                    {record.missing.length === 0 ? (
                      <Badge variant="success">Complete</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">{record.missing.map((key) => FIELD_LABELS[key]).join(', ')}</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {records.length > VISIBLE_ROWS ? (
        <p className="text-xs text-muted-foreground">
          Showing the newest {VISIBLE_ROWS} of {formatNumber(records.length)} candidates kept in memory.
        </p>
      ) : null}
    </div>
  )
}
