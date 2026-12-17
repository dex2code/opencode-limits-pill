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
