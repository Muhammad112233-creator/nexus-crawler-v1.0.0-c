import { beforeEach, describe, expect, it } from 'vitest'
import { resolveCrawlConfig } from '@/crawler/config'
import type { CrawlLogEntry, CrawlStats } from '@/crawler/types'
import { MAX_HISTORY_ENTRIES, MAX_HISTORY_LOG_LINES } from '@/history/types'
import { useHistoryStore } from '@/store/history-store'
import { makeConfig } from '@/test/crawl-helpers'

const store = () => useHistoryStore.getState()
const config = (seed = 'http://localhost:4400/') => resolveCrawlConfig(makeConfig({ seedUrls: [seed] }))
const stats = { discovered: 9, processed: 8, succeeded: 7, failed: 1, skipped: 1, bytes: 500, durationMs: 4000 } as CrawlStats
const log = (n: number): CrawlLogEntry[] => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, timestamp: i, level: 'info', message: `line ${i}` }) as CrawlLogEntry)

beforeEach(() => store().clear())

describe('history store', () => {
  it('begins a running entry with the settings and authorization basis but no notes', () => {
    const id = store().begin({ config: config(), rulesName: 'Default', now: 100 })
    expect(store().entries[0]).toMatchObject({ id, status: 'running', startedAt: 100, finishedAt: null, seedUrls: ['http://localhost:4400/'], authorizationBasis: 'owner', rulesName: 'Default' })
    expect(JSON.stringify(store().entries[0])).not.toContain('notes')
  })
  it('finishes with statistics, lead counts and a time-ordered log', () => {
    const id = store().begin({ config: config(), rulesName: 'Default', now: 100 })
    store().update(id, { status: 'completed', stats, leads: { added: 2, merged: 1 }, log: [...log(3)].reverse(), now: 900 })
    expect(store().entries[0]).toMatchObject({ status: 'completed', finishedAt: 900, stats: { processed: 8 }, leads: { added: 2, merged: 1, skippedSuppressed: 0 } })
    expect(store().entries[0]?.log.map((line) => line.message)).toEqual(['line 0', 'line 1', 'line 2'])
  })
  it('clears the finish time when a stopped crawl is resumed', () => {
    const id = store().begin({ config: config(), rulesName: 'Default' })
    store().update(id, { status: 'stopped' })
    expect(store().entries[0]?.finishedAt).not.toBeNull()
    store().update(id, { status: 'running' })
    expect(store().entries[0]?.finishedAt).toBeNull()
  })
  it('caps the log and the number of entries, newest first', () => {
    const id = store().begin({ config: config(), rulesName: 'x' })
    store().update(id, { status: 'completed', log: log(MAX_HISTORY_LOG_LINES + 50) })
    expect(store().entries[0]?.log).toHaveLength(MAX_HISTORY_LOG_LINES)
    for (let i = 0; i < MAX_HISTORY_ENTRIES + 5; i += 1) store().begin({ config: config(), rulesName: 'x' })
    expect(store().entries).toHaveLength(MAX_HISTORY_ENTRIES)
  })
  it('removes entries, ignores unknown ids, and adds imported entries once', () => {
    const id = store().begin({ config: config(), rulesName: 'x' })
    store().update('missing', { status: 'completed' })
    const copy = { ...store().entries[0]!, id: 'imported-1', startedAt: 1 }
    expect(store().addMany([copy, copy, store().entries[0]!])).toBe(1)
    expect(store().entries.map((entry) => entry.id)).toEqual([id, 'imported-1'])
    store().remove(id)
    expect(store().entries.map((entry) => entry.id)).toEqual(['imported-1'])
  })
})
