import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { EMPTY_KEYWORDS, normalizeKeywordSet, type KeywordSet } from '@/leads/keywords'
import { normalizeCallingCode } from '@/leads/match'
import { safeLocalStorage } from '@/lib/safe-storage'

export const LEAD_SETTINGS_KEY = 'nexus:lead-settings:v1'

interface LeadSettingsState {
  keywords: KeywordSet
  /** Default country calling code digits (for example "92"), used to match numbers written without "+". */
  callingCode: string
  setKeywords: (keywords: KeywordSet) => void
  setCallingCode: (code: string) => void
  reset: () => void
}

/** Small settings, so localStorage. Saved values are re-validated on load. */
export const useLeadSettingsStore = create<LeadSettingsState>()(
  persist(
    (set) => ({
      keywords: EMPTY_KEYWORDS,
      callingCode: '',
      setKeywords: (keywords) => set({ keywords: normalizeKeywordSet(keywords) }),
      setCallingCode: (code) => set({ callingCode: normalizeCallingCode(code) }),
      reset: () => set({ keywords: EMPTY_KEYWORDS, callingCode: '' }),
    }),
    {
      name: LEAD_SETTINGS_KEY,
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({ keywords: state.keywords, callingCode: state.callingCode }),
      merge: (persisted, current) => {
        const saved = typeof persisted === 'object' && persisted !== null ? (persisted as Record<string, unknown>) : {}
        return {
          ...current,
          keywords: normalizeKeywordSet(saved.keywords),
          callingCode: typeof saved.callingCode === 'string' ? normalizeCallingCode(saved.callingCode) : '',
        }
      },
    },
  ),
)
