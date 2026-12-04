import { create } from 'zustand'

export type StorageState = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error'

export interface PersistenceStatus {
  state: StorageState
  /** Plain-language explanation for the unavailable and error states. */
  message: string | null
  lastSavedAt: number | null
  /** True while changes are waiting to be written. */
  dirty: boolean
  /** What was read from storage at start-up. */
  loaded: { leads: number; suppressions: number; history: number; unreadable: number; interrupted: number }
  set: (patch: Partial<Omit<PersistenceStatus, 'set'>>) => void
}

export const initialPersistence = {
  state: 'idle' as StorageState,
  message: null as string | null,
  lastSavedAt: null as number | null,
  dirty: false,
  loaded: { leads: 0, suppressions: 0, history: 0, unreadable: 0, interrupted: 0 },
}

export const usePersistenceStore = create<PersistenceStatus>()((set) => ({
  ...initialPersistence,
  set: (patch) => set(patch),
}))
