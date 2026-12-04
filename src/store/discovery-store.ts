import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { briefTitle, DEFAULT_BRIEF, normalizeBrief, type DiscoveryBrief } from '@/discovery/brief'
import { safeLocalStorage } from '@/lib/safe-storage'

export const DISCOVERY_KEY = 'nexus:discovery:v1'
export const MAX_SAVED_BRIEFS = 50

export interface SavedBrief {
  id: string
  savedAt: number
  title: string
  brief: DiscoveryBrief
}

interface DiscoveryState {
  /** The form as you left it. */
  draft: DiscoveryBrief
  /** Saved search plans, newest first. A plan is not a search: it records what you intended to look for. */
  history: SavedBrief[]
  setDraft: (patch: Partial<DiscoveryBrief>) => void
  replaceDraft: (brief: DiscoveryBrief) => void
  save: (brief: DiscoveryBrief, now?: number) => SavedBrief
  remove: (id: string) => void
  clearHistory: () => void
  reset: () => void
}

const newId = (): string => `brief-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function normalizeHistory(raw: unknown): SavedBrief[] {
  if (!Array.isArray(raw)) return []
  const out: SavedBrief[] = []
  for (const item of raw.slice(0, MAX_SAVED_BRIEFS)) {
    if (typeof item !== 'object' || item === null) continue
    const entry = item as Record<string, unknown>
    const savedAt = typeof entry.savedAt === 'number' && Number.isFinite(entry.savedAt) ? entry.savedAt : null
    const id = typeof entry.id === 'string' && /^[\w:.-]{1,80}$/.test(entry.id) ? entry.id : null
    if (savedAt === null || id === null) continue
    const brief = normalizeBrief(entry.brief)
    out.push({ id, savedAt, title: briefTitle(brief), brief })
  }
  return out
}

/** Small, so localStorage. Everything read back is re-validated. */
export const useDiscoveryStore = create<DiscoveryState>()(
  persist(
    (set) => ({
      draft: DEFAULT_BRIEF,
      history: [],
      setDraft: (patch) => set((state) => ({ draft: normalizeBrief({ ...state.draft, ...patch }) })),
      replaceDraft: (brief) => set({ draft: normalizeBrief(brief) }),
      save: (brief, now = Date.now()) => {
        const clean = normalizeBrief(brief)
        const saved: SavedBrief = { id: newId(), savedAt: now, title: briefTitle(clean), brief: clean }
        set((state) => ({ history: [saved, ...state.history].slice(0, MAX_SAVED_BRIEFS) }))
        return saved
      },
      remove: (id) => set((state) => ({ history: state.history.filter((entry) => entry.id !== id) })),
      clearHistory: () => set({ history: [] }),
      reset: () => set({ draft: DEFAULT_BRIEF, history: [] }),
    }),
    {
      name: DISCOVERY_KEY,
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({ draft: state.draft, history: state.history }),
      merge: (persisted, current) => {
        const saved = typeof persisted === 'object' && persisted !== null ? (persisted as Record<string, unknown>) : {}
        return { ...current, draft: normalizeBrief(saved.draft ?? DEFAULT_BRIEF), history: normalizeHistory(saved.history) }
      },
    },
  ),
)
