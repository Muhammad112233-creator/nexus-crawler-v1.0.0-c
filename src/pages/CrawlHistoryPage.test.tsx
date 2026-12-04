import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { resolveCrawlConfig } from '@/crawler/config'
import type { CrawlStats } from '@/crawler/types'
import { useCrawlDraftStore } from '@/store/crawl-draft-store'
import { useHistoryStore } from '@/store/history-store'
import { makeConfig } from '@/test/crawl-helpers'
import { renderApp, resetAppState } from '@/test/render-app'

async function renderPage() {
  renderApp('/history')
  await screen.findByRole('heading', { level: 1, name: 'Crawl History' })
}

const stats = { discovered: 9, processed: 8, succeeded: 7, failed: 1, skipped: 1, bytes: 500, durationMs: 4000 } as CrawlStats
const seed = () =>
  act(() => {
    const id = useHistoryStore.getState().begin({ config: resolveCrawlConfig(makeConfig({ seedUrls: ['http://localhost:4400/'], maxDepth: 3 })), rulesName: 'Default' })
    useHistoryStore.getState().update(id, { status: 'completed', stats, leads: { added: 2, merged: 0 } })
  })

beforeEach(() => resetAppState())

describe('Crawl History page', () => {
  it('shows an honest empty state', async () => {
    await renderPage()
    expect(screen.getByText(/No crawls yet/i)).toBeInTheDocument()
  })

  it('lists a finished crawl with its status and host', async () => {
    seed()
    await renderPage()
    const row = screen.getAllByRole('row')[1] as HTMLElement
    expect(within(row).getByText('localhost:4400')).toBeInTheDocument()
    expect(within(row).getByText(/Completed/i)).toBeInTheDocument()
  })

  it('reuses settings but never the permission confirmation', async () => {
    seed()
    useCrawlDraftStore.getState().update({ authorized: true })
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /Reuse the settings of the crawl/ }))
    await screen.findByRole('heading', { level: 1, name: 'New Crawl' })
    const draft = useCrawlDraftStore.getState()
    expect(draft.values.seedsText).toContain('localhost:4400')
    expect(draft.values.maxDepth).toBe('3')
    expect(draft.values.authorized).toBe(false)
  })

  it('deletes one entry after confirmation', async () => {
    seed()
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /^Delete the crawl started/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(useHistoryStore.getState().entries).toHaveLength(0))
  })
})
