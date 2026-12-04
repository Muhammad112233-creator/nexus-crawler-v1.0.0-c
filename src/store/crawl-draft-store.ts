import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DEFAULT_FORM_VALUES, type CrawlFormValues } from '@/features/new-crawl/form'
import { safeLocalStorage } from '@/lib/safe-storage'

export const DRAFT_STORAGE_KEY = 'nexus:crawl-draft:v1'

interface DraftState {
  values: CrawlFormValues
  update: (patch: Partial<CrawlFormValues>) => void
  reset: () => void
}

/**
 * Remembers the New Crawl form between visits. The authorization checkbox is deliberately never
 * saved: the user confirms it again for every crawl.
 */
export const useCrawlDraftStore = create<DraftState>()(
  persist(
    (set) => ({
      values: DEFAULT_FORM_VALUES,
      update: (patch) => set((state) => ({ values: { ...state.values, ...patch } })),
      reset: () => set({ values: DEFAULT_FORM_VALUES }),
    }),
    {
      name: DRAFT_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({ values: { ...state.values, authorized: false } }),
      // Merge saved values over the defaults so fields added later never come back undefined.
      merge: (persisted, current) => {
        const saved = (persisted as { values?: Partial<CrawlFormValues> } | undefined)?.values
        return { ...current, values: { ...DEFAULT_FORM_VALUES, ...saved, authorized: false } }
      },
    },
  ),
)
