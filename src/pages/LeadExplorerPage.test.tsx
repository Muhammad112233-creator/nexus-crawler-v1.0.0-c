import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makeRecord } from '@/leads/helpers.test-util'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useLeadsStore } from '@/store/leads-store'
import { renderApp, resetAppState } from '@/test/render-app'

async function renderPage() {
  renderApp('/leads')
  await screen.findByRole('heading', { level: 1, name: 'Lead Explorer' })
}

const seed = () =>
  act(() => {
    useLeadsStore.getState().ingest([
      makeRecord({ name: 'Acme Realty', emails: ['info@acme.test'], phones: ['+924235550100'], city: 'Lahore', country: 'Pakistan', industry: 'Real estate agent', website: 'https://acme.test' }),
      makeRecord({ name: 'Blue Bakery', emails: ['hello@blue.test'], city: 'Berlin', country: 'Germany' }),
      makeRecord({ name: 'Cedar Clinic', socials: [{ platform: 'facebook', url: 'https://www.facebook.com/cedar' }] }),
    ])
  })

const table = () => screen.getByRole('table', { name: 'Collected leads' })
const rowsOf = () => within(table()).getAllByRole('row').slice(1)

describe('Lead Explorer page', () => {
  beforeEach(() => resetAppState())

  it('shows an honest empty state and the storage and consent notices', async () => {
    await renderPage()
    expect(screen.getByText('No leads yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start a crawl' })).toHaveAttribute('href', '/new-crawl')
    expect(screen.getByText('Nothing is being saved.')).toBeInTheDocument()
    expect(screen.getByText(/not consent to send someone marketing/)).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Collected leads' })).not.toBeInTheDocument()
  })

  it('lists leads with scores, status and no fake data', async () => {
    seed()
    await renderPage()
    expect(rowsOf()).toHaveLength(3)
    const acme = within(table()).getByRole('button', { name: 'Open details for Acme Realty' })
    expect(acme).toBeInTheDocument()
    expect(within(rowsOf()[0]!).getByText(/complete/)).toBeInTheDocument()
    expect(screen.getByLabelText('Lead summary')).toHaveTextContent('3')
  })

  it('searches and filters, and says when nothing matches', async () => {
    const user = userEvent.setup()
    seed()
    await renderPage()
    await user.type(screen.getByLabelText('Search'), 'berlin')
    expect(rowsOf()).toHaveLength(1)
    expect(within(table()).getByRole('button', { name: /Blue Bakery/ })).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Search'))
    await user.selectOptions(screen.getByLabelText('Missing'), 'email')
    expect(rowsOf()).toHaveLength(1)
    expect(within(table()).getByRole('button', { name: /Cedar Clinic/ })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Search'), 'zzzz')
    expect(screen.getByText('No leads match these filters.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(rowsOf()).toHaveLength(3)
  })

  it('reviews selected leads in bulk', async () => {
    const user = userEvent.setup()
    seed()
    await renderPage()
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Select all leads shown' }))
    expect(screen.getByText('3 selected')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    expect(useLeadsStore.getState().leads.every((lead) => lead.review === 'approved')).toBe(true)
    expect(screen.getByText('Marked 3 lead(s) as approved.')).toBeInTheDocument()
  })

  it('deletes only after confirmation, and Cancel keeps the lead', async () => {
    const user = userEvent.setup()
    seed()
    await renderPage()
    await user.click(screen.getByRole('checkbox', { name: 'Select Blue Bakery' }))
    await user.click(screen.getByRole('button', { name: /^Delete$/ }))
    const dialog = await screen.findByRole('dialog', { name: /Delete 1 lead/ })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(useLeadsStore.getState().leads).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: /^Delete$/ }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect(useLeadsStore.getState().leads.map((lead) => lead.name)).not.toContain('Blue Bakery')
    expect(screen.getByText('Deleted 1 lead(s).')).toBeInTheDocument()
  })

  it('suppresses a lead, lists what was remembered, and lets you remove an entry', async () => {
    const user = userEvent.setup()
    seed()
    await renderPage()
    await user.click(screen.getByRole('checkbox', { name: 'Select Acme Realty' }))
    await user.click(screen.getByRole('button', { name: /Suppress/ }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Suppress and delete' }))
    expect(useLeadsStore.getState().leads).toHaveLength(2)
    const list = screen.getByRole('list', { name: 'Suppressed values' })
    expect(within(list).getByText('info@acme.test')).toBeInTheDocument()
    expect(within(list).getByText('acme.test')).toBeInTheDocument()
    await user.click(within(list).getByRole('button', { name: 'Remove info@acme.test from the list' }))
    expect(within(screen.getByRole('list', { name: 'Suppressed values' })).queryByText('info@acme.test')).not.toBeInTheDocument()
  })

  it('adds a manual suppression and rejects an invalid one', async () => {
    const user = userEvent.setup()
    seed()
    await renderPage()
    await user.selectOptions(screen.getByLabelText('Type'), 'email')
    await user.type(screen.getByLabelText('Value'), 'not-an-email')
    await user.click(screen.getByRole('button', { name: 'Add to list' }))
    expect(screen.getByText(/not a valid email address/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Value'))
    await user.type(screen.getByLabelText('Value'), 'hello@blue.test')
    await user.click(screen.getByRole('button', { name: 'Add to list' }))
    expect(screen.getByText('Added. 1 matching lead(s) were removed.')).toBeInTheDocument()
    expect(useLeadsStore.getState().leads).toHaveLength(2)
  })

  it('opens the detail, shows attribution, and saves review, verification, notes and consent evidence', async () => {
    const user = userEvent.setup()
    seed()
    await renderPage()
    await user.click(within(table()).getByRole('button', { name: 'Open details for Acme Realty' }))
    const dialog = await screen.findByRole('dialog', { name: 'Acme Realty' })
    expect(within(dialog).getByText(/Where this was found/)).toBeInTheDocument()
    expect(within(dialog).getByText(/localhost:4400\/page-/)).toBeInTheDocument()
    expect(within(dialog).getByText(/No email was sent and no number was called/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Consent evidence')).toHaveValue('')
    await user.selectOptions(within(dialog).getByLabelText('Review status'), 'approved')
    await user.click(within(dialog).getByRole('button', { name: 'Mark as verified by me' }))
    await user.type(within(dialog).getByLabelText('Notes'), 'Called Monday')
    await user.type(within(dialog).getByLabelText('Consent evidence'), 'Signed up on our form')
    await user.click(within(dialog).getByRole('button', { name: 'Save notes' }))
    const lead = useLeadsStore.getState().leads.find((item) => item.name === 'Acme Realty')
    expect(lead).toMatchObject({ review: 'approved', verification: 'manually-verified', notes: 'Called Monday', consentNote: 'Signed up on our form' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(table()).getByRole('button', { name: 'Open details for Acme Realty' })).toHaveFocus()
  })

  it('merges two selected leads', async () => {
    const user = userEvent.setup()
    act(() => {
      useLeadsStore.getState().ingest([makeRecord({ name: 'Smith Dental', phones: ['+92300111'] }), makeRecord({ name: 'Smith Dental Clinic Lahore Branch', phones: ['+92300222'], emails: ['s@s.test'] })])
    })
    await renderPage()
    expect(screen.getByRole('button', { name: /Merge/ })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Select all leads shown' }))
    await user.click(screen.getByRole('button', { name: /Merge/ }))
    expect(useLeadsStore.getState().leads).toHaveLength(1)
    expect(screen.getByText('Merged 2 leads into one.')).toBeInTheDocument()
  })

  it('saving keywords re-scores leads and shows what was kept', async () => {
    const user = userEvent.setup()
    seed()
    await renderPage()
    await user.type(screen.getByLabelText('Primary keywords'), 'real estate{Enter}realty')
    await user.type(screen.getByLabelText('Default country calling code'), '+92')
    await user.click(screen.getByRole('button', { name: 'Save and re-score' }))
    expect(useLeadSettingsStore.getState().keywords.primary).toEqual(['real estate', 'realty'])
    expect(useLeadSettingsStore.getState().callingCode).toBe('92')
    expect(screen.getByLabelText('Default country calling code')).toHaveValue('92')
    expect(screen.getByText('Saved. All leads were re-scored.')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Relevance'), 'relevant')
    expect(rowsOf()).toHaveLength(1)
    expect(within(table()).getByRole('button', { name: /Acme Realty/ })).toBeInTheDocument()
  })

  it('deletes all leads after confirmation but keeps the do-not-contact list', async () => {
    const user = userEvent.setup()
    seed()
    act(() => {
      useLeadsStore.getState().addSuppression('domain', 'spam.test', '')
    })
    await renderPage()
    await user.click(screen.getByRole('button', { name: /Delete all 3 leads/ }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete everything' }))
    expect(useLeadsStore.getState().leads).toHaveLength(0)
    expect(useLeadsStore.getState().suppressions).toHaveLength(1)
    expect(screen.getByText('No leads yet')).toBeInTheDocument()
    // The confirmation must stay visible after the list card is gone.
    expect(screen.getByText('All leads deleted.')).toBeInTheDocument()
  })

  it('never renders crawled text as HTML', async () => {
    act(() => {
      useLeadsStore.getState().ingest([makeRecord({ name: '<img src=x onerror=alert(1)>Evil', emails: ['e@evil.test'], description: '<script>window.__pwned=1</script>' })])
    })
    await renderPage()
    expect(document.querySelector('img[src="x"]')).toBeNull()
    expect(within(table()).getByText('<img src=x onerror=alert(1)>Evil')).toBeInTheDocument()
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined()
  })
})
