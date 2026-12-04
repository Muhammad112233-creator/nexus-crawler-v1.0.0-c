import Dexie, { type Table } from 'dexie'
import type { HistoryEntry } from '@/history/types'
import type { Lead, Suppression } from '@/leads/types'

/**
 * The local database. Everything stays in this browser's IndexedDB; nothing is sent anywhere.
 *
 * Schema versions: add a new `this.version(n).stores(...)` (with `.upgrade()` if data must change) and never
 * edit an existing version. Rows are validated on every read (see leads/validate.ts), so an older or damaged
 * row is skipped instead of breaking the app.
 */
export const DB_NAME = 'nexus-crawler'

export class NexusDatabase extends Dexie {
  leads!: Table<Lead, string>
  suppressions!: Table<Suppression, string>
  history!: Table<HistoryEntry, string>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      leads: 'id, lastSeenAt, review, quality',
      suppressions: 'id, kind, value',
      history: 'id, startedAt',
    })
  }
}

let name = DB_NAME
let instance: NexusDatabase | null = null

export function getDb(): NexusDatabase {
  instance ??= new NexusDatabase(name)
  return instance
}

/** Tests use their own database name so they never share rows. */
export function useDatabaseName(next: string): void {
  instance?.close()
  instance = null
  name = next
}

export function closeDb(): void {
  instance?.close()
  instance = null
}
