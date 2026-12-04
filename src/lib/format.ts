const numberFormatter = new Intl.NumberFormat('en-US')

/** 12345 -> "12,345". Non-finite values render as an en dash. */
export function formatNumber(value: number): string {
  return Number.isFinite(value) ? numberFormatter.format(value) : '–'
}

/** 0.9234 -> "92.3%". Input is a ratio between 0 and 1. */
export function formatPercent(ratio: number, fractionDigits = 1): string {
  if (!Number.isFinite(ratio)) return '–'
  return `${(ratio * 100).toFixed(fractionDigits)}%`
}

/** 3725000 -> "1h 2m 5s". Sub-second durations render as "<1s". */
export function formatDuration(milliseconds: number): string {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return '–'
  const totalSeconds = Math.floor(milliseconds / 1000)
  if (totalSeconds < 1) return '<1s'
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const parts: string[] = []
  if (hours > 0) parts.push(`${hours}h`)
  if (hours > 0 || minutes > 0) parts.push(`${minutes}m`)
  parts.push(`${seconds}s`)
  return parts.join(' ')
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB'] as const

/** 1536 -> "1.5 KB". Uses 1024-based units. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '–'
  let value = bytes
  let unitIndex = 0
  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  const digits = unitIndex === 0 || value >= 100 ? 0 : 1
  return `${value.toFixed(digits)} ${BYTE_UNITS[unitIndex]}`
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

/** Epoch milliseconds -> "2 Dec 2026, 15:04". Invalid values render as an en dash. */
export function formatDateTime(milliseconds: number): string {
  return Number.isFinite(milliseconds) ? dateTimeFormatter.format(milliseconds) : '–'
}
