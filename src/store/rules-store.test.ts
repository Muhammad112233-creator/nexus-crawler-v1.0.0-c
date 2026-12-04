import { DEFAULT_RULE_SET, MAX_RULES } from '@/extraction/ruleset'
import { RULES_STORAGE_KEY, useRulesStore } from '@/store/rules-store'

beforeEach(() => {
  window.localStorage.removeItem(RULES_STORAGE_KEY)
  useRulesStore.getState().reset()
})

describe('rules store', () => {
  it('adds, updates, moves and removes rules without changing ids', () => {
    const { addRule, updateRule, moveRule, removeRule } = useRulesStore.getState()
    const first = addRule({ label: 'A', selector: 'h1' })
    const second = addRule({ label: 'B', selector: 'h2' })
    expect(first && second).toBeTruthy()
    updateRule(first ?? '', { label: 'A2', id: 'hijack' })
    expect(useRulesStore.getState().ruleSet.rules.map((r) => [r.id, r.label])).toEqual([[first, 'A2'], [second, 'B']])
    moveRule(second ?? '', -1)
    expect(useRulesStore.getState().ruleSet.rules.map((r) => r.label)).toEqual(['B', 'A2'])
    moveRule(second ?? '', -1) // already first: no change
    expect(useRulesStore.getState().ruleSet.rules.map((r) => r.label)).toEqual(['B', 'A2'])
    removeRule(first ?? '')
    expect(useRulesStore.getState().ruleSet.rules).toHaveLength(1)
  })

  it('stops adding at the maximum number of rules', () => {
    for (let i = 0; i < MAX_RULES; i += 1) useRulesStore.getState().addRule()
    expect(useRulesStore.getState().addRule()).toBeNull()
    expect(useRulesStore.getState().ruleSet.rules).toHaveLength(MAX_RULES)
  })

  it('toggles built-in extractors and renames', () => {
    useRulesStore.getState().setBuiltin('phones', false)
    useRulesStore.getState().rename('Realtors')
    expect(useRulesStore.getState().ruleSet).toMatchObject({ name: 'Realtors', builtins: { phones: false, emails: true } })
  })

  it('saves to localStorage', () => {
    useRulesStore.getState().addRule({ label: 'Saved', selector: 'h1', target: 'name' })
    const saved = JSON.parse(window.localStorage.getItem(RULES_STORAGE_KEY) ?? '{}') as { state?: { ruleSet?: { rules?: Array<{ label: string }> } } }
    expect(saved.state?.ruleSet?.rules?.[0]?.label).toBe('Saved')
  })

  it('falls back to the default when stored data is damaged or hostile', async () => {
    window.localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify({ state: { ruleSet: { version: 1, rules: [{ target: 'password', selector: 'x' }] } }, version: 1 }))
    await useRulesStore.persist.rehydrate()
    expect(useRulesStore.getState().ruleSet).toEqual(DEFAULT_RULE_SET)

    window.localStorage.setItem(RULES_STORAGE_KEY, '{not json')
    await useRulesStore.persist.rehydrate()
    expect(useRulesStore.getState().ruleSet).toEqual(DEFAULT_RULE_SET)
  })

  it('re-validates stored rules, switching off any with a broken selector', async () => {
    window.localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify({ state: { ruleSet: { version: 1, name: 'x', rules: [{ target: 'name', selector: 'div[', enabled: true, label: 'Bad' }] } }, version: 1 }))
    await useRulesStore.persist.rehydrate()
    expect(useRulesStore.getState().ruleSet.rules[0]?.enabled).toBe(false)
  })
})
