import { type ErrorDetail, GENERIC_FAILURE_MESSAGE } from "./errors.ts"
import { validateProviderStatusPayload } from "./provider-adapter.ts"
import type { ProviderCatalog } from "./provider-registry.ts"

/**
 * The normalized result of one status request.
 */
export type ProviderStatusResult =
  | {
      readonly status: "loaded"
      readonly pillText: string
      readonly detailText: string
      readonly detailTitle?: string
    }
  | { readonly status: "failed"; readonly error: ErrorDetail }
  | { readonly status: "unsupported" }

/**
 * The provider discovery output, matching the RPC wire shape.
 */
export interface ListProvidersOutput {
  /** Registered provider identifiers. */
  readonly providerIDs: readonly string[]
}

/**
 * The GUI's narrow port to the server status service.
 */
export interface ProviderStatusClient {
  /** Loads the provider catalog for the current server connection. */
  listProviders(options?: { readonly signal?: AbortSignal }): Promise<ProviderCatalog>
  /** Retrieves one provider's normalized status. */
  fetchStatus(
    input: { readonly providerID: string },
    options?: { readonly signal?: AbortSignal },
  ): Promise<ProviderStatusResult>
}

/**
 * The generic failure result used when a response cannot be decoded.
 */
export function genericFailureResult(): ProviderStatusResult {
  return { status: "failed", error: { message: GENERIC_FAILURE_MESSAGE } }
}

/**
 * Decodes the `listProviders` RPC output.
 */
export function decodeListProvidersOutput(value: unknown): ListProvidersOutput | undefined {
  if (typeof value !== "object" || value === null) return undefined
  if (!("providerIDs" in value) || !Array.isArray(value.providerIDs)) return undefined
  if (!value.providerIDs.every((providerID) => typeof providerID === "string")) return undefined
  return { providerIDs: [...value.providerIDs] }
}

/**
 * Decodes a status RPC output and validates display text.
 *
 * A `failed` result may carry an empty message; the dialog applies the fixed fallback.
 */
export function decodeProviderStatusResult(value: unknown): ProviderStatusResult | undefined {
  if (typeof value !== "object" || value === null) return undefined
  if (!("status" in value) || typeof value.status !== "string") return undefined

  if (value.status === "unsupported") return { status: "unsupported" }

  if (value.status === "loaded") {
    const payload = validateProviderStatusPayload(value)
    return payload === undefined ? undefined : { status: "loaded", ...payload }
  }

  if (value.status === "failed") {
    if (!("error" in value) || typeof value.error !== "object" || value.error === null) {
      return undefined
    }
    if (!("message" in value.error) || typeof value.error.message !== "string") {
      return undefined
    }
    const code = "code" in value.error ? value.error.code : undefined
    if (code !== undefined && typeof code !== "string") return undefined
    return code === undefined
      ? { status: "failed", error: { message: value.error.message } }
      : { status: "failed", error: { message: value.error.message, code } }
  }

  return undefined
}
