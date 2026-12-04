import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { PersistenceNotice } from '@/features/storage/persistence-notice'
import { initialPersistence, usePersistenceStore } from '@/store/persistence-store'

beforeEach(() => usePersistenceStore.setState({ ...initialPersistence }))
const set = (patch: Parameters<ReturnType<typeof usePersistenceStore.getState>['set']>[0]) => act(() => usePersistenceStore.getState().set(patch))

describe('PersistenceNotice', () => {
  it('says nothing is saved before storage starts', () => {
    render(<PersistenceNotice />)
    expect(screen.getByText('Nothing is being saved.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Try saving again/ })).not.toBeInTheDocument()
  })
  it('says saved only when storage is ready', () => {
    render(<PersistenceNotice />)
    set({ state: 'ready' })
    expect(screen.getByText(/Saved in this browser/)).toBeInTheDocument()
    expect(screen.queryByText('Nothing is being saved.')).not.toBeInTheDocument()
  })
  it('reports skipped damaged entries and interrupted crawls', () => {
    render(<PersistenceNotice />)
    set({ state: 'ready', loaded: { leads: 1, suppressions: 0, history: 1, unreadable: 2, interrupted: 1 } })
    expect(screen.getByText(/2 saved entries were damaged/)).toBeInTheDocument()
    expect(screen.getByText(/1 crawl ended without finishing/)).toBeInTheDocument()
  })
  it('offers a retry on a save error and explains unavailable storage', () => {
    render(<PersistenceNotice />)
    set({ state: 'error', message: 'Disk full.' })
    expect(screen.getByText('Your latest changes could not be saved.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try saving again' })).toBeInTheDocument()
    set({ state: 'unavailable', message: 'IndexedDB is blocked.' })
    expect(screen.getByText(/IndexedDB is blocked/)).toBeInTheDocument()
    expect(screen.getByText(/lost when you close or reload/)).toBeInTheDocument()
  })
})
