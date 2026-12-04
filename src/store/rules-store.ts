import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { createRule, DEFAULT_RULE_SET, MAX_RULES, parseRuleSet } from '@/extraction/ruleset'
import type { BuiltinToggles, ExtractionRule, RuleSet } from '@/extraction/types'
import { safeLocalStorage } from '@/lib/safe-storage'

export const RULES_STORAGE_KEY = 'nexus:rules:v1'

interface RulesState {
  ruleSet: RuleSet
  setRuleSet: (ruleSet: RuleSet) => void
  rename: (name: string) => void
  setBuiltin: (key: keyof BuiltinToggles, value: boolean) => void
  addRule: (rule?: Partial<ExtractionRule>) => string | null
  addRules: (rules: ExtractionRule[]) => void
  updateRule: (id: string, patch: Partial<ExtractionRule>) => void
  removeRule: (id: string) => void
  moveRule: (id: string, direction: -1 | 1) => void
  reset: () => void
}

/** Extraction rules are small settings, so they live in localStorage. Saved data is re-validated on load. */
export const useRulesStore = create<RulesState>()(
  persist(
    (set, get) => ({
      ruleSet: DEFAULT_RULE_SET,
      setRuleSet: (ruleSet) => set({ ruleSet }),
      rename: (name) => set((state) => ({ ruleSet: { ...state.ruleSet, name } })),
      setBuiltin: (key, value) => set((state) => ({ ruleSet: { ...state.ruleSet, builtins: { ...state.ruleSet.builtins, [key]: value } } })),
      addRule: (overrides) => {
        if (get().ruleSet.rules.length >= MAX_RULES) return null
        const rule = createRule(overrides)
        set((state) => ({ ruleSet: { ...state.ruleSet, rules: [...state.ruleSet.rules, rule] } }))
        return rule.id
      },
      addRules: (rules) =>
        set((state) => ({ ruleSet: { ...state.ruleSet, rules: [...state.ruleSet.rules, ...rules].slice(0, MAX_RULES) } })),
      updateRule: (id, patch) =>
        set((state) => ({ ruleSet: { ...state.ruleSet, rules: state.ruleSet.rules.map((rule) => (rule.id === id ? { ...rule, ...patch, id } : rule)) } })),
      removeRule: (id) => set((state) => ({ ruleSet: { ...state.ruleSet, rules: state.ruleSet.rules.filter((rule) => rule.id !== id) } })),
      moveRule: (id, direction) =>
        set((state) => {
          const rules = [...state.ruleSet.rules]
          const index = rules.findIndex((rule) => rule.id === id)
          const target = index + direction
          if (index === -1 || target < 0 || target >= rules.length) return state
          const [moved] = rules.splice(index, 1)
          if (moved) rules.splice(target, 0, moved)
          return { ruleSet: { ...state.ruleSet, rules } }
        }),
      reset: () => set({ ruleSet: DEFAULT_RULE_SET }),
    }),
    {
      name: RULES_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({ ruleSet: state.ruleSet }),
      // Never trust stored data: anything that is not a valid rule set falls back to the default.
      merge: (persisted, current) => {
        const parsed = parseRuleSet((persisted as { ruleSet?: unknown } | undefined)?.ruleSet)
        return { ...current, ruleSet: parsed.ok ? parsed.ruleSet : DEFAULT_RULE_SET }
      },
    },
  ),
)
