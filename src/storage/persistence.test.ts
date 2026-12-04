import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRecord } from '@/leads/helpers.test-util'
import { getDb, useDatabaseName } from '@/storage/db'
import { DEFAULT_BRIEF } from '@/discovery/brief'
import { useDiscoveryStore } from '@/store/discovery-store'
import { deleteAllLocalData, deleteStoredData, flushNow, retrySaving, startPersistence, stopPersistence } from '@/storage/persistence'
import { useHistoryStore } from '@/store/history-store'
import { useLeadSettingsStore } from '@/store/lead-settings-store'
import { useLeadsStore } from '@/store/leads-store'
import { usePersistenceStore } from '@/store/persistence-store'
import { useRulesStore } from '@/store/rules-store'
import { makeConfig } from '@/test/crawl-helpers'
import { resolveCrawlConfig } from '@/crawler/config'
import { initialMetrics, useMetricsStore } from '@/store/metrics-store'

let counter = 0

function resetStores() {
  useLeadsStore.getState().clearAll()
  useLeadsStore.getState().clearSuppressions()
  useHistoryStore.getState().clear()
  useLeadSettingsStore.getState().reset()
  useMetricsStore.setState({ metrics: initialMetrics })
}

beforeEach(() => {
  stopPersistence()
  globalThis.indexedDB = new IDBFactory()
  counter += 1
  useDatabaseName(`test-db-${counter}`)
  resetStores()
})

afterEach(() => {
  stopPersistence()
})

const config = () => resolveCrawlConfig(makeConfig())
const seedLeads = () =>
  useLeadsStore.getState().ingest([
    makeRecord({ name: 'Acme Realty', emails: ['info@acme.test'], phones: ['+924235550100'], website: 'https://acme.test' }),
    makeRecord({ name: 'Blue Bakery', emails: ['hello@blue.test'] }),
  ])

describe('persistence', () => {
  it('starts empty and ready', async () => {
    await startPersistence()
    expect(usePersistenceStore.getState()).toMatchObject({ state: 'ready', message: null })
    expect(usePersistenceStore.getState().loaded).toMatchObject({ leads: 0, suppressions: 0, history: 0 })
  })

  it('saves changes and loads them again in a fresh session', async () => {
    await startPersistence()
    seedLeads()
    useLeadsStore.getState().addSuppression('domain', 'spam.test', 'asked')
    useHistoryStore.getState().begin({ config: config(), rulesName: 'Default' })
    await flushNow()
    expect(await getDb().leads.count()).toBe(2)
    expect(await getDb().suppressions.count()).toBe(1)
    expect(await getDb().history.count()).toBe(1)
    expect(usePersistenceStore.getState().lastSavedAt).not.toBeNull()
    expect(usePersistenceStore.getState().dirty).toBe(false)

    // "Reload": same database, empty stores.
    const savedNames = useLeadsStore.getState().leads.map((lead) => lead.name)
    stopPersistence()
    useDatabaseName(`test-db-${counter}`)
    resetStores()
    await startPersistence()
    expect(useLeadsStore.getState().leads.map((lead) => lead.name)).toEqual(savedNames)
    expect(useLeadsStore.getState().suppressions).toHaveLength(1)
    expect(useHistoryStore.getState().entries).toHaveLength(1)
    expect(usePersistenceStore.getState().loaded).toMatchObject({ leads: 2, suppressions: 1, history: 1 })
  })

  it('writes only what changed, and deletes removed rows', async () => {
    await startPersistence()
    seedLeads()
    await flushNow()
    const bulkPut = vi.spyOn(getDb().leads, 'bulkPut')
    const bulkDelete = vi.spyOn(getDb().leads, 'bulkDelete')
    const [first, second] = useLeadsStore.getState().leads
    useLeadsStore.getState().setReview([first!.id], 'approved')
    await flushNow()
    expect(bulkPut).toHaveBeenCalledTimes(1)
    expect(bulkPut.mock.calls[0]?.[0]).toHaveLength(1)
    useLeadsStore.getState().deleteLeads([second!.id])
    await flushNow()
    expect(bulkDelete).toHaveBeenCalledWith([second!.id])
    expect(await getDb().leads.count()).toBe(1)
    expect((await getDb().leads.get(first!.id))?.review).toBe('approved')
  })

  it('saves automatically a moment after a change', async () => {
    await startPersistence()
    seedLeads()
    expect(usePersistenceStore.getState().dirty).toBe(true)
    await vi.waitFor(async () => expect(await getDb().leads.count()).toBe(2), { timeout: 3000 })
  })

  it('skips damaged rows, counts them, and keeps good ones', async () => {
    await startPersistence()
    seedLeads()
    await flushNow()
    stopPersistence()
    useDatabaseName(`test-db-${counter}`)
    await getDb().leads.put({ id: 'bad-1', name: 'No sources' } as never)
    await getDb().leads.put({ id: 'bad-2', sources: [{ url: 'javascript:alert(1)', foundAt: 1 }] } as never)
    resetStores()
    await startPersistence()
    expect(useLeadsStore.getState().leads).toHaveLength(2)
    expect(usePersistenceStore.getState().loaded.unreadable).toBe(2)
  })

  it('marks crawls left "running" by a closed tab as interrupted', async () => {
    await startPersistence()
    const id = useHistoryStore.getState().begin({ config: config(), rulesName: 'Default' })
    await flushNow()
    stopPersistence()
    useDatabaseName(`test-db-${counter}`)
    resetStores()
    await startPersistence()
    expect(useHistoryStore.getState().entries.find((entry) => entry.id === id)?.status).toBe('interrupted')
    expect(usePersistenceStore.getState().loaded.interrupted).toBe(1)
    await flushNow()
    expect((await getDb().history.get(id))?.status).toBe('interrupted')
  })

  it('keeps leads found before loading finished', async () => {
    await startPersistence()
    seedLeads()
    await flushNow()
    stopPersistence()
    useDatabaseName(`test-db-${counter}`)
    resetStores()
    useLeadsStore.getState().ingest([makeRecord({ name: 'Early Bird', emails: ['e@early.test'] })])
    await startPersistence()
    expect(useLeadsStore.getState().leads.map((lead) => lead.name).sort()).toEqual(['Acme Realty', 'Blue Bakery', 'Early Bird'])
    await flushNow()
    expect(await getDb().leads.count()).toBe(3)
  })

  it('reports unavailable storage honestly and keeps working in memory', async () => {
    const original = globalThis.indexedDB
    // @ts-expect-error simulating a browser with no IndexedDB
    delete globalThis.indexedDB
    await startPersistence()
    expect(usePersistenceStore.getState().state).toBe('unavailable')
    expect(usePersistenceStore.getState().message).toMatch(/no IndexedDB/)
    seedLeads()
    expect(useLeadsStore.getState().leads).toHaveLength(2)
    globalThis.indexedDB = original
  })

  it('shows a plain-language error when saving fails, and recovers on retry', async () => {
    await startPersistence()
    seedLeads()
    const failing = vi.spyOn(getDb().leads, 'bulkPut').mockRejectedValueOnce(Object.assign(new Error('full'), { name: 'QuotaExceededError' }))
    await flushNow()
    expect(usePersistenceStore.getState()).toMatchObject({ state: 'error', dirty: true })
    expect(usePersistenceStore.getState().message).toMatch(/no storage space left/)
    failing.mockRestore()
    await retrySaving()
    expect(usePersistenceStore.getState()).toMatchObject({ state: 'ready', dirty: false })
    expect(await getDb().leads.count()).toBe(2)
  })

  it('deletes leads, history or everything on request, including the database rows', async () => {
    await startPersistence()
    seedLeads()
    useLeadsStore.getState().addSuppression('domain', 'spam.test', '')
    useHistoryStore.getState().begin({ config: config(), rulesName: 'Default' })
    await flushNow()
    await deleteStoredData('history')
    expect(await getDb().history.count()).toBe(0)
    expect(await getDb().leads.count()).toBe(2)
    await deleteStoredData('leads')
    expect(await getDb().leads.count()).toBe(0)
    expect(await getDb().suppressions.count()).toBe(0)
  })

  it('deleting also removes saved rows that were skipped as damaged', async () => {
    await getDb().leads.put({ id: 'bad-1', name: 'No sources' } as never)
    await getDb().history.put({ id: 'bad-h' } as never)
    await startPersistence()
    expect(usePersistenceStore.getState().loaded.unreadable).toBe(2)
    await deleteStoredData('leads')
    expect(await getDb().leads.count()).toBe(0)
    expect(await getDb().history.count()).toBe(1)
    await deleteStoredData('history')
    expect(await getDb().history.count()).toBe(0)
  })

  it('delete all also removes rules, keywords and every nexus localStorage key', async () => {
    await startPersistence()
    seedLeads()
    useLeadSettingsStore.getState().setKeywords({ primary: ['x'], secondary: [], exact: [], negative: [] })
    useRulesStore.getState().rename('My rules')
    window.localStorage.setItem('nexus:other', '1')
    window.localStorage.setItem('unrelated', '1')
    useDiscoveryStore.getState().save({ ...DEFAULT_BRIEF, country: 'Pakistan' })
    await flushNow()
    await deleteAllLocalData()
    expect(useDiscoveryStore.getState().history).toEqual([])
    expect(await getDb().leads.count()).toBe(0)
    expect(window.localStorage.getItem('nexus:other')).toBeNull()
    expect(Object.keys(window.localStorage).filter((key) => key.startsWith('nexus:'))).toEqual([])
    expect(window.localStorage.getItem('unrelated')).toBe('1')
    expect(useLeadSettingsStore.getState().keywords.primary).toEqual([])
    expect(useRulesStore.getState().ruleSet.name).not.toBe('My rules')
    window.localStorage.removeItem('unrelated')
  })
})
