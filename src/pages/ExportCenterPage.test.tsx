import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildBackupJson, buildLeadsCsv } from '@/exports/leads-export'
import { makeRecord } from '@/leads/helpers.test-util'
import { useHistoryStore } from '@/store/history-store'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useLeadsStore } from '@/store/leads-store'
import { useRulesStore } from '@/store/rules-store'
import { renderApp, resetAppState } from '@/test/render-app'

const downloads: { name: string; type: string; text: string }[] = []

beforeEach(() => {
  resetAppState()
  downloads.length = 0
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, type: '', text: '' })
  })
})
afterEach(() => vi.restoreAllMocks())

async function renderPage() {
  renderApp('/export')
  await screen.findByRole('heading', { level: 1, name: 'Export Center' })
}

const seed = () =>
  act(() => {
    useLeadsStore.getState().ingest([
      makeRecord({ name: '=HYPERLINK("http://x.test")', emails: ['a@acme.test'] }),
      makeRecord({ name: 'Blue Bakery', emails: ['b@blue.test'], phones: ['+924235550100'] }),
    ])
  })

describe('Export Center page', () => {
  it('has nothing to download when there are no leads', async () => {
    await renderPage()
    expect(screen.getByRole('button', { name: /Download CSV/ })).toBeDisabled()
    expect(screen.getByText(/There are no leads yet/)).toBeInTheDocument()
    expect(screen.getByText(/not consent to send marketing|not .*consent/i)).toBeInTheDocument()
  })

  it('counts the leads in scope and downloads a file', async () => {
    seed()
    await renderPage()
    expect(screen.getByText(/of 2 leads will be exported/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Download CSV/ }))
    expect(downloads).toHaveLength(1)
    expect(downloads[0]?.name).toMatch(/^nexus-leads-.*\.csv$/)
    expect(screen.getAllByRole('status').some((node) => /Downloaded 2 leads/.test(node.textContent ?? ''))).toBe(true)
  })

  it('previews CSV with formula protection applied', async () => {
    seed()
    await renderPage()
    await userEvent.click(screen.getByText(/Preview the first/))
    const preview = screen.getByLabelText('Export preview').textContent ?? ''
    expect(preview).toContain("'=HYPERLINK")
    expect(preview).toContain("'+924235550100")
    expect(preview).not.toContain('﻿')
  })

  it('switches to JSON and changes the download name', async () => {
    seed()
    await renderPage()
    await userEvent.selectOptions(screen.getByLabelText('Format'), 'json')
    await userEvent.click(screen.getByRole('button', { name: /Download JSON/ }))
    expect(downloads[0]?.name).toMatch(/\.json$/)
  })

  it('refuses a file that is not a NEXUS CRAWLER export and imports nothing', async () => {
    await renderPage()
    const file = new File(['{"hello":1}'], 'other.json', { type: 'application/json' })
    await userEvent.upload(screen.getByLabelText(/Restore from a JSON/), file)
    await waitFor(() => expect(screen.getAllByRole('status').some((n) => n.className.includes('destructive') && (n.textContent ?? '') !== '')).toBe(true))
    expect(screen.queryByRole('group', { name: 'Import summary' })).not.toBeInTheDocument()
    expect(useLeadsStore.getState().leads).toHaveLength(0)
  })

  it('stages a backup, then imports it only after confirmation, restoring settings only when ticked', async () => {
    seed()
    const leads = useLeadsStore.getState().leads
    const backup = buildBackupJson({
      leads,
      suppressions: [],
      history: [],
      keywords: { ...useLeadSettingsStore.getState().keywords, primary: ['bakery'] },
      ruleSet: useRulesStore.getState().ruleSet,
    })
    act(() => {
      useLeadsStore.getState().clearAll()
    })
    await renderPage()
    await userEvent.upload(screen.getByLabelText(/Restore from a JSON/), new File([backup], 'backup.json', { type: 'application/json' }))
    const summary = await screen.findByRole('group', { name: 'Import summary' })
    expect(summary).toHaveTextContent('2 lead(s)')
    expect(useLeadsStore.getState().leads).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Import' }))
    expect(useLeadsStore.getState().leads).toHaveLength(2)
    expect(useLeadSettingsStore.getState().keywords.primary).toEqual([])
    expect(screen.getAllByRole('status').some((n) => /Imported 2 new lead/.test(n.textContent ?? ''))).toBe(true)
  })

  it('cancelling an import leaves the data alone', async () => {
    seed()
    const csvLike = buildBackupJson({ leads: useLeadsStore.getState().leads, suppressions: [], history: [], keywords: useLeadSettingsStore.getState().keywords, ruleSet: useRulesStore.getState().ruleSet })
    act(() => useLeadsStore.getState().clearAll())
    await renderPage()
    await userEvent.upload(screen.getByLabelText(/Restore from a JSON/), new File([csvLike], 'b.json', { type: 'application/json' }))
    await screen.findByRole('group', { name: 'Import summary' })
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('group', { name: 'Import summary' })).not.toBeInTheDocument()
    expect(useLeadsStore.getState().leads).toHaveLength(0)
  })

  it('downloads a full backup even with only history', async () => {
    await renderPage()
    expect(useHistoryStore.getState().entries).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: /Download full backup/ }))
    expect(downloads[0]?.name).toMatch(/^nexus-backup-.*\.json$/)
  })

  it('csv builder and page agree on the header', () => {
    expect(buildLeadsCsv([]).split('\r\n')[0]).toContain('name,website')
  })
})
