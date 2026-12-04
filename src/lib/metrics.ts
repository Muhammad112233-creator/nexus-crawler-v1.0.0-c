/**
 * Success rate = share of processed pages that did not fail.
 * "Processed" counts every page the crawler attempted, including failures.
 * Returns null when nothing has been processed so the UI can show "–" instead of a misleading 0% or 100%.
 */
export function computeSuccessRate(processed: number, failed: number): number | null {
  if (!Number.isFinite(processed) || !Number.isFinite(failed) || processed <= 0) return null
  const succeeded = Math.max(0, processed - Math.max(0, failed))
  return Math.min(1, succeeded / processed)
}
