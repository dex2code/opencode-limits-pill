import {
  GENERIC_FAILURE_MESSAGE,
  isAbortError,
  type ProviderRegistry,
  type ProviderStatusResult,
  toErrorDetail,
  validateProviderStatusPayload,
} from "../core/index.ts"

/**
 * One status request's cancellation signal.
 */
export interface StatusRequestOptions {
  /** Aborts the adapter call. */
  readonly signal: AbortSignal
}

/**
 * Looks up the active provider's adapter, validates its output, and maps failures to safe
 * user-facing error details.
 */
export class StatusService {
  readonly #registry: ProviderRegistry

  /**
   * @param registry - The registered provider adapters.
   */
  constructor(registry: ProviderRegistry) {
    this.#registry = registry
  }

  /**
   * Retrieves one provider's status.
   *
   * Aborted requests reject; they never become a user-visible failure.
   */
  async fetchStatus(
    providerID: string,
    options: StatusRequestOptions,
  ): Promise<ProviderStatusResult> {
    const adapter = this.#registry.get(providerID)
    if (adapter === undefined) return { status: "unsupported" }

    try {
      const payload = await adapter.fetchStatus({ signal: options.signal })
      const valid = validateProviderStatusPayload(payload)
      if (valid === undefined) {
        return { status: "failed", error: { message: GENERIC_FAILURE_MESSAGE } }
      }
      if (valid.detailTitle === undefined) {
        return { status: "loaded", pillText: valid.pillText, detailText: valid.detailText }
      }
      return {
        status: "loaded",
        pillText: valid.pillText,
        detailText: valid.detailText,
        detailTitle: valid.detailTitle,
      }
    } catch (error) {
      if (options.signal.aborted || isAbortError(error)) throw error
      return { status: "failed", error: toErrorDetail(error) }
    }
  }
}
