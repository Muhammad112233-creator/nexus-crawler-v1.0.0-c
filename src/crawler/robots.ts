/**
 * robots.txt parsing and matching, following RFC 9309:
 * - a group applies to the crawler if one of its User-agent lines equals our product token,
 *   otherwise the "*" group applies; groups that name the same agent are merged
 * - the longest matching pattern wins; on a tie Allow wins
 * - "*" matches any run of characters and a trailing "$" anchors the end of the path
 * - an empty Disallow allows everything
 *
 * Matching uses a small non-backtracking matcher instead of regular expressions. A hostile
 * robots.txt can contain patterns such as "/*a*a*a*a*b" that make a regex take exponential
 * time; this matcher is bounded by pattern length times path length.
 */

export const CRAWLER_TOKEN = 'nexuscrawler'

/** Defensive limits so a hostile robots.txt cannot create pathological matching work. */
const MAX_RULES = 10_000
const MAX_PATTERN_LENGTH = 1000
const MAX_WILDCARDS_PER_PATTERN = 10
const MAX_CRAWL_DELAY_SECONDS = 60

export interface RobotsRule {
  allow: boolean
  pattern: string
  /** The pattern split on "*". */
  segments: string[]
  /** The pattern ended with "$". */
  anchored: boolean
}

export interface RobotsPolicy {
  rules: RobotsRule[]
  /** Seconds between requests requested by the site, capped at 60. */
  crawlDelaySeconds: number | null
  /** Which group matched: our token, "*", or null when no group applied. */
  matchedAgent: string | null
}

export const ALLOW_ALL: RobotsPolicy = { rules: [], crawlDelaySeconds: null, matchedAgent: null }

interface Group {
  agents: string[]
  rules: RobotsRule[]
  crawlDelay: number | null
}

function compilePattern(pattern: string): Pick<RobotsRule, 'segments' | 'anchored'> | null {
  if (pattern.length > MAX_PATTERN_LENGTH) return null
  const anchored = pattern.endsWith('$')
  const body = anchored ? pattern.slice(0, -1) : pattern
  const segments = body.split('*')
  if (segments.length - 1 > MAX_WILDCARDS_PER_PATTERN) return null
  return { segments, anchored }
}

/**
 * Glob match where "*" is the only wildcard. The first segment must be a prefix; the
 * following segments are found left to right (the leftmost match is always optimal when
 * "*" is the only wildcard); an anchored pattern must end exactly at the end of the path.
 */
function matchesRule(rule: RobotsRule, text: string): boolean {
  const { segments, anchored } = rule
  const first = segments[0] ?? ''
  if (segments.length === 1) return anchored ? text === first : text.startsWith(first)
  if (!text.startsWith(first)) return false

  let position = first.length
  for (let index = 1; index < segments.length - 1; index += 1) {
    const segment = segments[index] ?? ''
    const found = text.indexOf(segment, position)
    if (found === -1) return false
    position = found + segment.length
  }

  const last = segments[segments.length - 1] ?? ''
  if (anchored) return text.length - last.length >= position && text.endsWith(last)
  return last === '' || text.indexOf(last, position) !== -1
}

export function parseRobots(text: string, agentToken: string = CRAWLER_TOKEN): RobotsPolicy {
  const token = agentToken.toLowerCase()
  const groups: Group[] = []
  let current: Group | null = null
  let currentHasRules = false
  let totalRules = 0

  const lines = text.replace(/^﻿/, '').split(/\r\n|\r|\n/)
  for (const rawLine of lines) {
    const withoutComment = rawLine.split('#', 1)[0] ?? ''
    const colon = withoutComment.indexOf(':')
    if (colon === -1) continue
    const field = withoutComment.slice(0, colon).trim().toLowerCase()
    const value = withoutComment.slice(colon + 1).trim()

    if (field === 'user-agent') {
      // A user-agent line after rules starts a new group; consecutive ones share a group.
      if (current === null || currentHasRules) {
        current = { agents: [], rules: [], crawlDelay: null }
        groups.push(current)
        currentHasRules = false
      }
      current.agents.push(value.toLowerCase())
      continue
    }

    if (current === null) continue

    if (field === 'allow' || field === 'disallow') {
      currentHasRules = true
      if (value === '' || totalRules >= MAX_RULES) continue
      const compiled = compilePattern(value)
      if (compiled === null) continue
      current.rules.push({ allow: field === 'allow', pattern: value, ...compiled })
      totalRules += 1
    } else if (field === 'crawl-delay') {
      currentHasRules = true
      const seconds = Number(value)
      if (Number.isFinite(seconds) && seconds >= 0 && current.crawlDelay === null) {
        current.crawlDelay = Math.min(seconds, MAX_CRAWL_DELAY_SECONDS)
      }
    }
  }

  let matchedAgent: string | null = token
  let selected = groups.filter((group) => group.agents.includes(token))
  if (selected.length === 0) {
    matchedAgent = '*'
    selected = groups.filter((group) => group.agents.includes('*'))
  }
  if (selected.length === 0) return ALLOW_ALL

  const rules = selected.flatMap((group) => group.rules)
  const delays = selected.map((group) => group.crawlDelay).filter((value): value is number => value !== null)
  return { rules, crawlDelaySeconds: delays[0] ?? null, matchedAgent }
}

/** `pathWithQuery` is the URL path plus query string, e.g. "/a/b?x=1". */
export function isPathAllowed(policy: RobotsPolicy, pathWithQuery: string): boolean {
  if (pathWithQuery === '/robots.txt') return true
  let best: RobotsRule | null = null
  for (const rule of policy.rules) {
    if (!matchesRule(rule, pathWithQuery)) continue
    if (best === null || rule.pattern.length > best.pattern.length) {
      best = rule
    } else if (rule.pattern.length === best.pattern.length && rule.allow && !best.allow) {
      best = rule
    }
  }
  return best === null ? true : best.allow
}
