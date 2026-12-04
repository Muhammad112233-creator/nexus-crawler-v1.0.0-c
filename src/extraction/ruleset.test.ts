import { createRule, DEFAULT_RULE_SET, exampleRules, MAX_RULES, parseRuleSet, parseRuleSetJson, serializeRuleSet } from '@/extraction/ruleset'
import type { RuleSet } from '@/extraction/types'

const valid = (): RuleSet => ({ ...DEFAULT_RULE_SET, name: 'Test', rules: [createRule({ label: 'H', selector: 'h1', target: 'name' })] })

describe('parseRuleSet', () => {
  it('accepts a valid rule set and regenerates unique ids', () => {
    const input = { ...valid(), rules: [{ ...valid().rules[0], id: 'same' }, { ...valid().rules[0], id: 'same' }] }
    const result = parseRuleSet(input)
    expect(result.ok).toBe(true)
    if (result.ok) {
      const ids = result.ruleSet.rules.map((rule) => rule.id)
      expect(new Set(ids).size).toBe(2)
      expect(ids).not.toContain('same')
    }
  })

  it.each([
    [null, /not a rule set/],
    [[], /not a rule set/],
    [{ version: 2, rules: [] }, /version/],
    [{ version: 1 }, /no "rules"/],
    [{ version: 1, rules: [1] }, /Rule 1 is not an object/],
    [{ version: 1, rules: [{ target: 'password', selector: 'a' }] }, /unknown target "password"/],
  ])('rejects %j', (input, message) => {
    const result = parseRuleSet(input)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join(' ')).toMatch(message)
  })

  it('rejects more than the maximum number of rules', () => {
    const rules = Array.from({ length: MAX_RULES + 1 }, () => ({ target: 'name', selector: 'h1' }))
    expect(parseRuleSet({ version: 1, rules }).ok).toBe(false)
  })

  it('keeps a rule with a broken selector but switches it off and warns', () => {
    const result = parseRuleSet({ version: 1, rules: [{ target: 'name', selector: 'div[', enabled: true, label: 'Bad' }] })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.ruleSet.rules[0]?.enabled).toBe(false)
      expect(result.warnings.join(' ')).toMatch(/Rule 1.*switched off/)
    }
  })

  it('cleans and caps text, drops unknown fields and unsafe attribute characters', () => {
    const result = parseRuleSet({
      version: 1,
      name: `  ${'n'.repeat(300)}  `,
      evil: '<script>',
      rules: [{ target: 'custom', selector: 'h1', label: 'L‮abel', attribute: 'hr"ef onclick', source: 'attribute', transform: 'rm -rf', extra: 1 }],
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.ruleSet.name).toHaveLength(80)
      expect(result.ruleSet).not.toHaveProperty('evil')
      const rule = result.ruleSet.rules[0]
      expect(rule?.label).toBe('Label')
      expect(rule?.attribute).toBe('hrefonclick')
      expect(rule?.transform).toBe('collapse-space')
      expect(rule).not.toHaveProperty('extra')
    }
  })

  it('is not affected by prototype-pollution keys', () => {
    const result = parseRuleSetJson('{"version":1,"rules":[],"builtins":{"__proto__":{"polluted":true},"emails":false},"__proto__":{"polluted":true}}')
    expect(result.ok).toBe(true)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    if (result.ok) expect(result.ruleSet.builtins.emails).toBe(false)
  })
})

describe('JSON import and export', () => {
  it('round-trips and does not export internal ids', () => {
    const original = { ...valid(), rules: exampleRules() }
    const text = serializeRuleSet(original)
    expect(text).not.toContain('"id"')
    const back = parseRuleSetJson(text)
    expect(back.ok).toBe(true)
    if (back.ok) expect(back.ruleSet.rules.map(({ id: _id, ...rest }) => rest)).toEqual(original.rules.map(({ id: _id, ...rest }) => rest))
  })

  it('rejects invalid JSON and oversized files', () => {
    expect(parseRuleSetJson('{nope')).toEqual({ ok: false, errors: ['The file is not valid JSON.'] })
    expect(parseRuleSetJson(' '.repeat(300_000)).ok).toBe(false)
  })

  it('example rules are all valid selectors', () => {
    const result = parseRuleSet({ version: 1, rules: exampleRules() })
    expect(result.ok && result.warnings).toEqual([])
  })
})
