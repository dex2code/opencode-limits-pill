/**
 * The input passed to an adapter for one retrieval attempt.
 */
export interface FetchStatusInput {
  /** Aborts the retrieval when the caller or plugin goes away. */
  readonly signal: AbortSignal
}

/**
 * Normalized, display-ready subscription text returned by an adapter.
 *
 * `pillText` is a single line; `detailText` may contain line breaks. `detailTitle` is an
 * optional single-line title (for example the subscription name) rendered by the details
 * dialog in place of the generic title; adapters that omit it keep the generic title. The
 * core never reinterprets provider-specific values.
 */
export interface ProviderStatusPayload {
  /** One-line short text for the pill. */
  readonly pillText: string
  /** Full text for the details dialog; line breaks are preserved. */
  readonly detailText: string
  /** Optional one-line title for the details dialog. */
  readonly detailTitle?: string
}

/**
 * The extension point for one provider's subscription status.
 *
 * Adding a provider means adding an implementation of this interface and registering it
 * with the server composition root.
 */
export interface ProviderAdapter {
  /** The exact provider identifier from the active model. */
  readonly providerID: string
  /** Retrieves and normalizes one provider status. */
  fetchStatus(input: FetchStatusInput): Promise<ProviderStatusPayload>
}

/**
 * Validates a provider status payload without rewriting its text.
 *
 * Empty or whitespace-only text is invalid, `pillText` and `detailTitle` must not contain
 * line breaks, and an absent `detailTitle` stays absent.
 */
export function validateProviderStatusPayload(value: unknown): ProviderStatusPayload | undefined {
  if (typeof value !== "object" || value === null) return undefined
  if (!("pillText" in value) || !("detailText" in value)) return undefined

  const pillText = value.pillText
  const detailText = value.detailText
  const detailTitle = "detailTitle" in value ? value.detailTitle : undefined

  if (typeof pillText !== "string" || pillText.trim().length === 0) return undefined
  if (typeof detailText !== "string" || detailText.trim().length === 0) return undefined
  if (/[\r\n]/.test(pillText)) return undefined

  if (detailTitle !== undefined) {
    if (typeof detailTitle !== "string" || detailTitle.trim().length === 0) return undefined
    if (/[\r\n]/.test(detailTitle)) return undefined
    return { pillText, detailText, detailTitle }
  }

  return { pillText, detailText }
}

/**
 * Asserts that a value is a structurally valid adapter.
 */
export function assertProviderAdapter(value: unknown): asserts value is ProviderAdapter {
  if (typeof value !== "object" || value === null) {
    throw new TypeError("A provider adapter must be an object.")
  }
  if (!("providerID" in value) || typeof value.providerID !== "string") {
    throw new TypeError("A provider adapter must have a string providerID.")
  }
  if (value.providerID.length === 0) {
    throw new TypeError("A provider adapter providerID must not be empty.")
  }
  if (!("fetchStatus" in value) || typeof value.fetchStatus !== "function") {
    throw new TypeError("A provider adapter must have a fetchStatus function.")
  }
}
