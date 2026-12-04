import { formatBytes, formatDuration, formatNumber, formatPercent } from '@/lib/format'

describe('formatNumber', () => {
  it('adds thousands separators', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
  })
  it('renders non-finite values as an en dash', () => {
    expect(formatNumber(Number.NaN)).toBe('–')
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('–')
  })
})

describe('formatPercent', () => {
  it('formats a ratio', () => {
    expect(formatPercent(0.9234)).toBe('92.3%')
    expect(formatPercent(1, 0)).toBe('100%')
  })
  it('handles invalid input', () => {
    expect(formatPercent(Number.NaN)).toBe('–')
  })
})

describe('formatDuration', () => {
  it('formats sub-second, seconds, minutes and hours', () => {
    expect(formatDuration(400)).toBe('<1s')
    expect(formatDuration(5000)).toBe('5s')
    expect(formatDuration(65_000)).toBe('1m 5s')
    expect(formatDuration(3_725_000)).toBe('1h 2m 5s')
  })
  it('keeps zero minutes when hours are present', () => {
    expect(formatDuration(3_605_000)).toBe('1h 0m 5s')
  })
  it('rejects negative or invalid input', () => {
    expect(formatDuration(-1)).toBe('–')
    expect(formatDuration(Number.NaN)).toBe('–')
  })
})

describe('formatBytes', () => {
  it('scales through units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
  it('does not exceed GB and rejects invalid input', () => {
    expect(formatBytes(2 * 1024 ** 4)).toBe('2048 GB')
    expect(formatBytes(-5)).toBe('–')
  })
})
