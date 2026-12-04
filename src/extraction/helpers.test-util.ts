import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DEFAULT_RULE_SET } from '@/extraction/ruleset'
import type { RuleSet } from '@/extraction/types'

export function loadFixture(name: string): Document {
  const html = readFileSync(resolve(process.cwd(), 'fixtures', 'extraction', name), 'utf8')
  return new DOMParser().parseFromString(html, 'text/html')
}

export function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html')
}

export const rulesWith = (overrides: Partial<RuleSet>): RuleSet => ({ ...DEFAULT_RULE_SET, ...overrides })
