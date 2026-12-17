/**
 * Shared helpers for decoding untrusted provider payloads.
 */

/** A plain (non-array) object of unknown shape. */
export type UnknownRecord = Record<string, unknown>

/**
 * Whether a decoded JSON value is a plain (non-array) object, the accepted top-level shape
 * for every provider response.
 */
export function isPlainRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
