import { describe, expect, it } from 'vitest'
import { EMPTY_KEYWORDS, MAX_KEYWORDS_PER_LIST, normalizeKeywordSet, parseKeywordList, scoreRelevance } from '@/leads/keywords'

const kw = (partial: Partial<typeof EMPTY_KEYWORDS>) => ({ ...EMPTY_KEYWORDS, ...partial })

describe('parseKeywordList', () => {
  it('splits on lines, commas and semicolons, trims and removes duplicates', () => {
    expect(parseKeywordList('real estate, Dentist\n  dentist ;\n\n plumber')).toEqual(['real estate', 'Dentist', 'plumber'])
  })
  it('caps the list length and strips control characters', () => {
    expect(parseKeywordList(Array.from({ length: 80 }, (_, i) => `k${i}`).join('\n'))).toHaveLength(MAX_KEYWORDS_PER_LIST)
    expect(parseKeywordList('bad\u0000word')).toEqual(['badword'])
  })
})

describe('normalizeKeywordSet', () => {
  it('drops everything that is not a string list', () => {
    expect(normalizeKeywordSet({ primary: ['a', 5, null], secondary: 'x', evil: ['y'] })).toEqual({ primary: ['a'], secondary: [], exact: [], negative: [] })
    expect(normalizeKeywordSet(null)).toEqual(EMPTY_KEYWORDS)
  })
})

describe('scoreRelevance', () => {
  it('is not scored without positive keywords', () => {
    expect(scoreRelevance('Acme Realty', EMPTY_KEYWORDS)).toMatchObject({ score: null, label: 'unscored' })
  })
  it('scores a primary match as relevant and ignores word order and plurals', () => {
    const result = scoreRelevance('Estate agents and real property', kw({ primary: ['real estate agent'] }))
    expect(result.label).toBe('relevant')
    expect(result.score).toBe(50)
    expect(result.matched).toEqual(['real estate agent'])
  })
  it('does not let secondary keywords make a lead relevant alone', () => {
    const result = scoreRelevance('Lahore property office', kw({ primary: ['dentist'], secondary: ['lahore', 'property', 'office', 'karachi'] }))
    expect(result.score).toBe(30)
    expect(result.label).toBe('possible')
  })
  it('needs an exact phrase word for word', () => {
    expect(scoreRelevance('estate real', kw({ exact: ['real estate'] })).label).toBe('irrelevant')
    expect(scoreRelevance('The Real Estate Office', kw({ exact: ['real estate'] })).score).toBe(20)
  })
  it('excludes on a negative keyword, whatever else matched', () => {
    const result = scoreRelevance('Used cars and real estate', kw({ primary: ['real estate'], negative: ['used cars'] }))
    expect(result).toMatchObject({ score: 0, label: 'excluded', excludedBy: ['used cars'] })
  })
  it('caps at 100', () => {
    const many = kw({ primary: ['a', 'b', 'c', 'd'], exact: ['a b', 'c d', 'a b c'], secondary: ['a', 'b', 'c', 'd'] })
    expect(scoreRelevance('a b c d', many).score).toBeLessThanOrEqual(100)
  })
  it('matches non-Latin text', () => {
    expect(scoreRelevance('پراپرٹی ڈیلر لاہور', kw({ primary: ['پراپرٹی'] })).label).toBe('relevant')
  })
  it('does not match part of a word', () => {
    expect(scoreRelevance('Carpenter', kw({ primary: ['car'] })).label).toBe('irrelevant')
  })
})
