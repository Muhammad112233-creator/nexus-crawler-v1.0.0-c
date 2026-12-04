import { MAX_SELECTOR_LENGTH, validateSelector } from '@/extraction/selector'

describe('validateSelector', () => {
  it.each(['h1', 'a[href^="tel:"]', '.contact .phone, address', 'ul > li:nth-child(2)', 'div:not(.x)'])('accepts %s', (selector) => {
    expect(validateSelector(selector)).toEqual({ ok: true })
  })

  it.each(['div[', '..x', '#', '>>', 'p:unknown-pseudo(', '<script>'])('rejects %s with a clear message', (selector) => {
    const result = validateSelector(selector)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/not a valid CSS selector/)
  })

  it('asks for a selector when empty or only spaces', () => {
    for (const value of ['', '   ']) {
      const result = validateSelector(value)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/Enter a CSS selector/)
    }
  })

  it('rejects over-long selectors', () => {
    const result = validateSelector('a'.repeat(MAX_SELECTOR_LENGTH + 1))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/at most 300/)
  })
})
