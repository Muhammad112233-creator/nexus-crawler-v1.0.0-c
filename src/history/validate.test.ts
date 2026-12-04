import { describe, expect, it } from 'vitest'
import { validateHistoryEntry } from '@/history/validate'

const entry = {
  id: 'crawl-1',
  startedAt: 1000,
  finishedAt: 2000,
  status: 'completed',
  seedUrls: ['http://localhost:4400/'],
  additionalOrigins: [],
  settings: { maxDepth: 2, maxPages: 50, requestDelayMs: 1000, timeoutMs: 10000, maxResponseBytes: 2097152, concurrencyPerOrigin: 1, respectRobots: true, maxRetries: 0 },
  authorizationBasis: 'owner',
  stats: { discovered: 5, processed: 5, succeeded: 4, failed: 1, skipped: 0, bytes: 1234, durationMs: 1000 },
  leads: { added: 1, merged: 1, skippedSuppressed: 0 },
  rulesName: 'Default',
  log: [{ at: 1500, level: 'warning', message: 'slow', url: 'http://localhost:4400/x' }],
}

describe('validateHistoryEntry', () => {
  it('round-trips a valid entry', () => {
    expect(validateHistoryEntry(JSON.parse(JSON.stringify(entry)))).toEqual(entry)
  })
  it('rejects entries without an id, start time or usable seed', () => {
    expect(validateHistoryEntry({ ...entry, id: '' })).toBeNull()
    expect(validateHistoryEntry({ ...entry, startedAt: 'yesterday' })).toBeNull()
    expect(validateHistoryEntry({ ...entry, seedUrls: ['ftp://x'] })).toBeNull()
    expect(validateHistoryEntry(null)).toBeNull()
  })
  it('clamps numbers, fixes bad enums, and drops unsafe log urls', () => {
    const result = validateHistoryEntry({ ...entry, status: 'weird', authorizationBasis: 'nope', stats: { ...entry.stats, processed: -5, bytes: 'x' }, log: [{ at: 5, level: 'bad', message: 'm\u0000', url: 'javascript:x' }, { nope: 1 }] })
    expect(result?.status).toBe('interrupted')
    expect(result?.authorizationBasis).toBe('terms-reviewed')
    expect(result?.stats).toMatchObject({ processed: 0, bytes: 0 })
    expect(result?.log).toEqual([{ at: 5, level: 'info', message: 'm' }])
  })
})
