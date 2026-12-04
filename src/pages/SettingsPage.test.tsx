import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { makeRecord } from '@/leads/helpers.test-util'
import { useHistoryStore } from '@/store/history-store'
import { useLeadsStore } from '@/store/leads-store'
import { resolveCrawlConfig } from '@/crawler/config'
import { makeConfig } from '@/test/crawl-helpers'
import { renderApp, resetAppState } from '@/test/render-app'

async function renderPage() {
  renderApp('/settings')
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
}

beforeEach(() => resetAppState())

describe('Settings page data controls', () => {
  it('shows zero counts and disabled delete buttons on a clean install', async () => {
    await renderPage()
    expect(screen.getByRole('heading', { name: 'Your data' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Delete crawl history/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Delete leads and do-not-contact/ })).toBeDisabled()
    expect(screen.getByText('Nothing is being saved.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Collapse the sidebar|sidebar/i)).toBeInTheDocument()
  })

  it('deletes leads only after confirmation, and keeps history', async () => {
    act(() => {
      useLeadsStore.getState().ingest([makeRecord({ name: 'Acme', emails: ['a@acme.test'] })])
      useHistoryStore.getState().begin({ config: resolveCrawlConfig(makeConfig({ seedUrls: ['http://localhost:4400/'] })), rulesName: 'x' })
    })
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /Delete leads and do-not-contact/ }))
    const dialog = await screen.findByRole('dialog')
    expect(useLeadsStore.getState().leads).toHaveLength(1)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete leads' }))
    await waitFor(() => expect(useLeadsStore.getState().leads).toHaveLength(0))
    expect(useHistoryStore.getState().entries).toHaveLength(1)
  })

  it('cancelling the confirmation deletes nothing', async () => {
    act(() => {
      useLeadsStore.getState().ingest([makeRecord({ name: 'Acme', emails: ['a@acme.test'] })])
    })
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /Delete leads and do-not-contact/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: /Cancel/ }))
    expect(useLeadsStore.getState().leads).toHaveLength(1)
  })

  it('deletes everything, including history', async () => {
    act(() => {
      useLeadsStore.getState().ingest([makeRecord({ name: 'Acme', emails: ['a@acme.test'] })])
      useHistoryStore.getState().begin({ config: resolveCrawlConfig(makeConfig({ seedUrls: ['http://localhost:4400/'] })), rulesName: 'x' })
    })
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Delete everything' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete everything' }))
    await waitFor(() => expect(useHistoryStore.getState().entries).toHaveLength(0))
    expect(useLeadsStore.getState().leads).toHaveLength(0)
  })
})
