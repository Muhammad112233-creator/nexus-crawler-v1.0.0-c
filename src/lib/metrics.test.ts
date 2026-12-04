import { computeSuccessRate } from '@/lib/metrics'

describe('computeSuccessRate', () => {
  it('is null until something has been processed', () => {
    expect(computeSuccessRate(0, 0)).toBeNull()
    expect(computeSuccessRate(-3, 0)).toBeNull()
  })

  it('is the share of processed pages that did not fail', () => {
    expect(computeSuccessRate(200, 20)).toBe(0.9)
    expect(computeSuccessRate(10, 0)).toBe(1)
    expect(computeSuccessRate(10, 10)).toBe(0)
  })

  it('stays within 0..1 even if failures exceed processed pages', () => {
    expect(computeSuccessRate(5, 9)).toBe(0)
    expect(computeSuccessRate(5, -2)).toBe(1)
  })

  it('treats non-finite input as unknown', () => {
    expect(computeSuccessRate(Number.NaN, 0)).toBeNull()
    expect(computeSuccessRate(10, Number.POSITIVE_INFINITY)).toBeNull()
  })
})
