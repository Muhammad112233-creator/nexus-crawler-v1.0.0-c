import { cleanText } from '@/extraction/normalize'
import { MAX_SELECTOR_LENGTH, validateSelector } from '@/extraction/selector'
import { FIELD_KEYS, type BuiltinToggles, type ExtractionRule, type RuleSet, type RuleTarget, type Transform, type ValueSource } from '@/extraction/types'

export const MAX_RULES = 50
export const MAX_IMPORT_BYTES = 200_000

export const DEFAULT_BUILTINS: BuiltinToggles = { emails: true, phones: true, social: true, jsonLd: true, meta: true }

export const DEFAULT_RULE_SET: RuleSet = { version: 1, name: 'My extraction rules', builtins: DEFAULT_BUILTINS, rules: [] }

const TARGETS: readonly RuleTarget[] = [...FIELD_KEYS, 'custom']
const SOURCES: readonly ValueSource[] = ['text', 'attribute']
const TRANSFORMS: readonly Transform[] = ['none', 'lowercase', 'collapse-space']

let counter = 0
export function newRuleId(): string {
  counter += 1
  const random = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10)
  return `rule-${random}-${counter}`
}

export function createRule(overrides: Partial<ExtractionRule> = {}): ExtractionRule {
  return {
    id: newRuleId(),
    label: 'New rule',
    enabled: true,
    target: 'custom',
    customName: 'Custom field',
    selector: '',
    source: 'text',
    attribute: 'href',
    multiple: false,
    transform: 'collapse-space',
    ...overrides,
  }
}

/** Example rules that match the local test website, for trying the editor. */
export function exampleRules(): ExtractionRule[] {
  return [
    createRule({ label: 'Page heading as business name', target: 'name', selector: 'h1', transform: 'collapse-space' }),
    createRule({ label: 'Street address', target: 'custom', customName: 'Address', selector: 'address.location', transform: 'collapse-space' }),
    createRule({ label: 'Phone links', target: 'phone', selector: 'a[href^="tel:"]', source: 'attribute', attribute: 'href', multiple: true }),
  ]
}

export type ParseResult = { ok: true; ruleSet: RuleSet; warnings: string[] } | { ok: false; errors: string[] }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)

/**
 * Validates a rule set from outside the app (an import file or saved settings). Unknown fields are
 * dropped, text is cleaned and capped, ids are regenerated, and a rule with an invalid selector is
 * kept but disabled, with a warning.
 */
export function parseRuleSet(input: unknown): ParseResult {
  if (!isRecord(input)) return { ok: false, errors: ['The file is not a rule set (expected a JSON object).'] }
  if (input.version !== 1) return { ok: false, errors: ['Unsupported rule set version. Expected version 1.'] }
  if (!Array.isArray(input.rules)) return { ok: false, errors: ['The rule set has no "rules" list.'] }
  if (input.rules.length > MAX_RULES) return { ok: false, errors: [`A rule set can hold at most ${MAX_RULES} rules (this one has ${input.rules.length}).`] }

  const warnings: string[] = []
  const rules: ExtractionRule[] = []
  const errors: string[] = []

  input.rules.forEach((item, index) => {
    const position = `Rule ${index + 1}`
    if (!isRecord(item)) {
      errors.push(`${position} is not an object.`)
      return
    }
    const target = TARGETS.includes(item.target as RuleTarget) ? (item.target as RuleTarget) : null
    if (target === null) {
      errors.push(`${position}: unknown target "${String(item.target).slice(0, 30)}".`)
      return
    }
    const selector = typeof item.selector === 'string' ? item.selector.trim().slice(0, MAX_SELECTOR_LENGTH + 1) : ''
    const source = SOURCES.includes(item.source as ValueSource) ? (item.source as ValueSource) : 'text'
    const transform = TRANSFORMS.includes(item.transform as Transform) ? (item.transform as Transform) : 'collapse-space'
    let enabled = bool(item.enabled, true)
    const check = validateSelector(selector)
    if (!check.ok) {
      if (enabled) warnings.push(`${position}: ${check.error} The rule was imported switched off.`)
      enabled = false
    }
    rules.push(
      createRule({
        label: cleanText(typeof item.label === 'string' ? item.label : '', 80) || `Rule ${index + 1}`,
        enabled,
        target,
        customName: cleanText(typeof item.customName === 'string' ? item.customName : '', 60) || 'Custom field',
        selector: selector.slice(0, MAX_SELECTOR_LENGTH),
        source,
        attribute: cleanText(typeof item.attribute === 'string' ? item.attribute : 'href', 40).replace(/[^a-zA-Z0-9:_-]/g, '') || 'href',
        multiple: bool(item.multiple, false),
        transform,
      }),
    )
  })
  if (errors.length > 0) return { ok: false, errors }

  const rawBuiltins = isRecord(input.builtins) ? input.builtins : {}
  const builtins: BuiltinToggles = {
    emails: bool(rawBuiltins.emails, true),
    phones: bool(rawBuiltins.phones, true),
    social: bool(rawBuiltins.social, true),
    jsonLd: bool(rawBuiltins.jsonLd, true),
    meta: bool(rawBuiltins.meta, true),
  }
  const name = cleanText(typeof input.name === 'string' ? input.name : '', 80) || DEFAULT_RULE_SET.name
  return { ok: true, ruleSet: { version: 1, name, builtins, rules }, warnings }
}

export function parseRuleSetJson(text: string): ParseResult {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, errors: ['That file is too large to be a rule set.'] }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'] }
  }
  return parseRuleSet(data)
}

export function serializeRuleSet(ruleSet: RuleSet): string {
  const exported = { ...ruleSet, rules: ruleSet.rules.map(({ id: _id, ...rest }) => rest) }
  return JSON.stringify(exported, null, 2)
}
