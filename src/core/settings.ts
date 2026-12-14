/**
 * The persisted plugin settings.
 */
export interface RefreshSettings {
  /** Whole seconds between refreshes, 30–3600. */
  readonly refreshIntervalSeconds: number
}

/**
 * The default interval: three minutes.
 */
export const DEFAULT_REFRESH_INTERVAL_SECONDS = 180

/**
 * The smallest accepted interval.
 */
export const MIN_REFRESH_INTERVAL_SECONDS = 30

/**
 * The largest accepted interval.
 */
export const MAX_REFRESH_INTERVAL_SECONDS = 3600

/**
 * The outcome of validating one settings draft.
 */
export type RefreshIntervalValidation =
  | { readonly ok: true; readonly seconds: number }
  | { readonly ok: false; readonly reason: "empty" | "not-an-integer" | "out-of-range" }

/**
 * Validates a whole-number interval in the inclusive 30–3600 range.
 */
export function isValidRefreshInterval(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_REFRESH_INTERVAL_SECONDS &&
    value <= MAX_REFRESH_INTERVAL_SECONDS
  )
}

/**
 * Parses a settings draft. Only plain decimal digits are accepted as whole seconds.
 */
export function parseRefreshInterval(input: string): RefreshIntervalValidation {
  const value = input.trim()
  if (value.length === 0) return { ok: false, reason: "empty" }
  if (!/^\d+$/.test(value)) return { ok: false, reason: "not-an-integer" }

  const seconds = Number(value)
  return isValidRefreshInterval(seconds)
    ? { ok: true, seconds }
    : { ok: false, reason: "out-of-range" }
}

/**
 * Normalizes a stored interval to the default when it is missing or invalid.
 */
export function normalizeRefreshIntervalSeconds(value: unknown): number {
  return isValidRefreshInterval(value) ? value : DEFAULT_REFRESH_INTERVAL_SECONDS
}

/**
 * Normalizes an arbitrary stored settings value.
 */
export function normalizeRefreshSettings(value: unknown): RefreshSettings {
  if (typeof value !== "object" || value === null) {
    return { refreshIntervalSeconds: DEFAULT_REFRESH_INTERVAL_SECONDS }
  }
  const interval = "refreshIntervalSeconds" in value ? value.refreshIntervalSeconds : undefined
  return { refreshIntervalSeconds: normalizeRefreshIntervalSeconds(interval) }
}
