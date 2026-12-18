/**
 * A human-readable failure reason that is safe to show to the user.
 */
export interface ErrorDetail {
  /** A safe, user-facing explanation. */
  readonly message: string
  /** An optional stable code for expected provider failures. */
  readonly code?: string
}

/**
 * The fixed fallback used whenever no safe, non-empty error message is available.
 */
export const GENERIC_FAILURE_MESSAGE = "Subscription data could not be retrieved."

/** The smallest envelope error code interpolated into a safe failure message. */
export const ENVELOPE_CODE_MIN = 0

/** The largest envelope error code interpolated into a safe failure message. */
export const ENVELOPE_CODE_MAX = 999_999

/** The smallest valid HTTP status code (RFC 9110 §15 classes 1xx–5xx). */
export const HTTP_STATUS_MIN = 100

/** The largest valid HTTP status code (RFC 9110 §15 classes 1xx–5xx). */
export const HTTP_STATUS_MAX = 599

/**
 * Whether `value` is a provider-reported envelope error code that may be interpolated into
 * a safe failure message: an integer inside the accepted range. Anything else must fall
 * back to the frozen structural-anomaly reason so unvalidated provider data never reaches
 * the UI.
 */
export function isValidEnvelopeCode(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= ENVELOPE_CODE_MIN &&
    value <= ENVELOPE_CODE_MAX
  )
}

/**
 * Whether `value` is an HTTP status that may be interpolated into a safe failure message: an
 * integer inside the RFC 9110 §15 status-code classes (1xx–5xx). Anything else must fall
 * back to the frozen structural-anomaly reason so intermediary garbage never reaches the UI.
 */
export function isValidHttpStatus(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= HTTP_STATUS_MIN &&
    value <= HTTP_STATUS_MAX
  )
}

/**
 * An expected provider failure. Adapters should throw this instead of raw provider errors so
 * the status service can expose a user-facing message without leaking secrets.
 */
export class ProviderAdapterError extends Error {
  /** An optional stable code for expected provider failures. */
  readonly code: string | undefined

  /**
   * @param message - A safe, user-facing failure reason.
   * @param options - An optional stable code and cause.
   */
  constructor(message: string, options?: { readonly code?: string; readonly cause?: unknown }) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause })
    this.name = "ProviderAdapterError"
    this.code = options?.code
  }
}

/**
 * Maps an adapter or transport failure to a safe `ErrorDetail`.
 *
 * Unknown thrown values are intentionally replaced with the fixed fallback so stack traces,
 * credentials, and raw provider responses never reach the UI.
 */
export function toErrorDetail(error: unknown): ErrorDetail {
  if (error instanceof ProviderAdapterError) {
    const message = error.message.trim()
    if (message.length > 0) {
      return error.code === undefined || error.code.length === 0
        ? { message }
        : { message, code: error.code }
    }
  }
  return { message: GENERIC_FAILURE_MESSAGE }
}

/**
 * Whether a rejection came from cancellation rather than a real failure.
 */
export function isAbortError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false
  const name = "name" in error ? error.name : undefined
  return name === "AbortError"
}

/**
 * Creates an error shaped like a cancellation, matching `isAbortError`.
 */
export function createAbortError(): Error {
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}
