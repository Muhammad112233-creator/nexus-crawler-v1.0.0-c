import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRecord } from '@/leads/helpers.test-util'
import { useCrawlDraftStore } from '@/store/crawl-draft-store'
import { useDiscoveryStore } from '@/store/discovery-store'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useLeadsStore } from '@/store/leads-store'
import { renderApp, resetAppState } from '@/test/render-app'

async function renderPage() {
  renderApp('/discovery')
  await screen.findByRole('heading', { level: 1, name: 'Global Discovery' })
}

beforeEach(() => resetAppState())

describe('Global Discovery page: plan', () => {
  it('opens on the plan tab with the honesty note and every source with its real status', async () => {
    await renderPage()
    expect(screen.getByRole('tab', { name: 'Plan a search', selected: true })).toBeInTheDocument()
    expect(screen.getByText(/searches nothing by itself/)).toBeInTheDocument()
    const sources = screen.getByRole('list', { name: 'Source availability' })
    for (const name of ['Facebook', 'Instagram', 'LinkedIn', 'X (Twitter)', 'YouTube', 'TikTok', 'Pinterest', 'Reddit', 'Google (public web index)']) {
      expect(within(sources).getByText(name)).toBeInTheDocument()
    }
    // No social platform is ever offered as crawlable.
    const facebook = within(sources).getByText('Facebook').closest('li') as HTMLElement
    expect(within(facebook).getByText('Search link only')).toBeInTheDocument()
    expect(within(facebook).queryByText(/Can be crawled/)).not.toBeInTheDocument()
  })

  it('gives no links until there are keywords, then builds links the person opens themselves', async () => {
    await renderPage()
    expect(screen.getByText(/Add at least one keyword/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Primary keywords'), 'real estate')
    const link = await screen.findByRole('link', { name: 'Open Google: public web in a new tab' })
    expect(link).toHaveAttribute('href', expect.stringContaining('https://www.google.com/search?q='))
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByText('"real estate"')).toBeInTheDocument()
  })

  it('adds place fields only for a country or region scope', async () => {
    await renderPage()
    expect(screen.queryByLabelText('Country')).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Where'), 'country')
    await userEvent.type(screen.getByLabelText('Country'), 'Pakistan')
    expect(screen.getByLabelText('City (optional)')).toBeInTheDocument()
    expect(useDiscoveryStore.getState().draft.country).toBe('Pakistan')
  })

  it('clamps limits to safe values', async () => {
    await renderPage()
    const box = screen.getByLabelText('Most pages to fetch')
    await userEvent.clear(box)
    await userEvent.type(box, '99999')
    expect(useDiscoveryStore.getState().draft.maxResults).toBe(2000)
  })

  it('saves a plan and says nothing was searched', async () => {
    await renderPage()
    expect(screen.getByRole('button', { name: /Save this plan/ })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Primary keywords'), 'dentist')
    await userEvent.click(screen.getByRole('button', { name: /Save this plan/ }))
    expect(screen.getByText(/Nothing was searched/)).toBeInTheDocument()
    expect(useDiscoveryStore.getState().history).toHaveLength(1)
  })

  it('applies the keywords to scoring on request', async () => {
    await renderPage()
    await userEvent.type(screen.getByLabelText('Primary keywords'), 'dentist')
    await userEvent.click(screen.getByRole('button', { name: /Use these keywords for scoring/ }))
    expect(useLeadSettingsStore.getState().keywords.primary).toEqual(['dentist'])
  })

  it('sends only crawlable addresses to New Crawl and never carries the permission confirmation', async () => {
    useCrawlDraftStore.getState().update({ authorized: true })
    await renderPage()
    await userEvent.click(screen.getByLabelText('Addresses'))
    await userEvent.paste('https://acme.test/ https://www.facebook.com/acme ftp://x.test/')
    await userEvent.click(screen.getByRole('button', { name: 'Find addresses' }))
    const summary = screen.getByLabelText('Addresses found')
    expect(summary).toHaveTextContent('1 address can go to New Crawl')
    expect(summary).toHaveTextContent('1 on social platforms are kept for you to open yourself')
    expect(within(summary).getByRole('link', { name: /facebook.com\/acme/ })).toHaveAttribute('rel', 'noopener noreferrer')
    await userEvent.click(screen.getByRole('button', { name: /Send 1 to New Crawl/ }))
    await screen.findByRole('heading', { level: 1, name: 'New Crawl' })
    const draft = useCrawlDraftStore.getState().values
    expect(draft.seedsText).toBe('https://acme.test/')
    expect(draft.authorized).toBe(false)
  })

  it('tabs work with the arrow keys', async () => {
    await renderPage()
    screen.getByRole('tab', { name: 'Plan a search' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Results', selected: true })).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Saved plans', selected: true })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Plan a search', selected: true })).toHaveFocus()
  })
})

describe('Global Discovery page: results', () => {
  const seed = () =>
    act(() => {
      useLeadSettingsStore.getState().setKeywords({ primary: ['realty'], secondary: [], exact: [], negative: ['bakery'] })
      useLeadsStore.getState().ingest([
        makeRecord({ name: 'Acme Realty', emails: ['a@acme.test'], country: 'Pakistan', city: 'Lahore', industry: 'Realty' }),
        makeRecord({ name: 'Blue Bakery', emails: ['b@blue.test'], country: 'UK', industry: 'Bakery' }),
        makeRecord({ name: 'Cedar', country: 'Atlantis' }),
      ])
    })
  const open = async () => {
    await renderPage()
    await userEvent.click(screen.getByRole('tab', { name: 'Results' }))
  }

  it('is honestly empty with no leads', async () => {
    await open()
    expect(screen.getByText('No leads to analyse yet')).toBeInTheDocument()
  })

  it('shows real totals, the relevance split, the map and keyword counts', async () => {
    seed()
    await open()
    expect(screen.getByText(/Average completeness \d+%/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Relevance of 3 leads' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Verification of 3 leads' })).toBeInTheDocument()
    const map = screen.getByRole('group', { name: /World map with 2 countries marked/ })
    expect(within(map).getByRole('button', { name: 'Pakistan: 1 lead' })).toBeInTheDocument()
    expect(within(map).getByRole('button', { name: 'United Kingdom: 1 lead' })).toBeInTheDocument()
    expect(screen.getByText(/1 lead names a country this app does not recognise/)).toBeInTheDocument()
    expect(screen.getByText('− bakery')).toBeInTheDocument()
  })

  it('selecting a country bubble from the keyboard names it', async () => {
    seed()
    await open()
    const bubble = screen.getByRole('button', { name: 'Pakistan: 1 lead' })
    bubble.focus()
    await userEvent.keyboard('{Enter}')
    expect(bubble).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('status').some((node) => /Pakistan\s*·\s*1 lead/.test(node.textContent ?? ''))).toBe(true)
  })

  it('downloads the numbers as a CSV', async () => {
    seed()
    const created: Blob[] = []
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn((blob: Blob) => { created.push(blob); return 'blob:x' }), revokeObjectURL: vi.fn() }))
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    await open()
    await userEvent.click(screen.getByRole('button', { name: /Download these numbers/ }))
    await waitFor(() => expect(created).toHaveLength(1))
    expect(created[0]?.type).toContain('text/csv')
    vi.restoreAllMocks()
  })
})

describe('Global Discovery page: saved plans', () => {
  it('lists, reuses and deletes plans', async () => {
    act(() => {
      useDiscoveryStore.getState().save({ ...useDiscoveryStore.getState().draft, keywords: { primary: ['dentist'], secondary: [], exact: [], negative: [] }, country: 'Pakistan', scope: 'country' }, 1)
    })
    await renderPage()
    await userEvent.click(screen.getByRole('tab', { name: 'Saved plans' }))
    const list = screen.getByRole('list', { name: 'Saved search plans' })
    expect(within(list).getByText(/dentist in Pakistan/)).toBeInTheDocument()
    await userEvent.click(within(list).getByRole('button', { name: /Reuse the plan/ }))
    expect(screen.getByRole('tab', { name: 'Plan a search', selected: true })).toBeInTheDocument()
    expect((screen.getByLabelText('Primary keywords') as HTMLTextAreaElement).value).toBe('dentist')
    await userEvent.click(screen.getByRole('tab', { name: 'Saved plans' }))
    await userEvent.click(screen.getByRole('button', { name: /Delete the plan/ }))
    expect(screen.getByText('No saved search plans')).toBeInTheDocument()
  })
})
