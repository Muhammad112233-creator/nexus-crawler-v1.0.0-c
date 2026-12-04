import { contrastRatio, hexToRgb, relativeLuminance } from '@/lib/color'

describe('hexToRgb', () => {
  it('parses 6 and 3 digit hex', () => {
    expect(hexToRgb('#080b14')).toEqual({ r: 8, g: 11, b: 20 })
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 })
  })
  it('throws on invalid input', () => {
    expect(() => hexToRgb('red')).toThrow()
    expect(() => hexToRgb('#12345')).toThrow()
  })
})

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(relativeLuminance('#000000')).toBe(0)
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5)
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
  })
  it('is symmetric', () => {
    expect(contrastRatio('#00d4ff', '#080b14')).toBeCloseTo(contrastRatio('#080b14', '#00d4ff'), 10)
  })
})
