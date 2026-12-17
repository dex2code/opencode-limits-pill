import {
  createAbortError,
  type FetchStatusInput,
  isAbortError,
  type ProviderAdapter,
  type ProviderStatusPayload,
  withRetrievalGuard,
} from "../../core/index.ts"
import { fetchMoonshotBalance } from "./client.ts"
import { MOONSHOT_BALANCE_TIMEOUT_MS } from "./constants.ts"
import { createMoonshotFailure } from "./errors.ts"
import { formatMoonshotDetails, formatMoonshotPill } from "./format.ts"
import type { MoonshotAdapterDependencies } from "./ports.ts"

/**
 * The built-in Moonshot balance adapter for one platform instance.
 *
 * Both official providers (`moonshotai`, `moonshotai-cn`) are served by this class; the
 * injected platform configuration fixes the identity, endpoint, currency, and messages.
 */
export class MoonshotBalanceAdapter implements ProviderAdapter {
  /** The exact OpenCode provider identifier taken from the platform configuration. */
  readonly providerID: string
  readonly #platform: MoonshotAdapterDependencies["platform"]
  readonly #credentials: MoonshotAdapterDependencies["credentials"]
  readonly #fetch: MoonshotAdapterDependencies["fetch"]

  /**
   * @param dependencies - The injected platform configuration, credential source, and transport.
   */
  constructor(dependencies: MoonshotAdapterDependencies) {
    this.providerID = dependencies.platform.providerID
    this.#platform = dependencies.platform
    this.#credentials = dependencies.credentials
    this.#fetch = dependencies.fetch
  }

  /**
   * Retrieves the active account balance and formats the display payload.
   *
   * The whole retrieval, including credential resolution, is bounded by the platform timeout
   * even if the injected transport ignores abort. Caller cancellation rejects with an abort
   * error; a timeout rejects with the safe unavailable failure.
   *
   * @param input - The retrieval request; `input.signal` cancels the retrieval.
   * @returns Display-ready pill and detail text for the active Moonshot account.
   * @throws A safe `ProviderAdapterError` on expected failures, or an abort error when cancelled.
   */
  async fetchStatus(input: FetchStatusInput): Promise<ProviderStatusPayload> {
    return withRetrievalGuard(input.signal, (signal) => this.#retrieve(signal), {
      timeoutMs: MOONSHOT_BALANCE_TIMEOUT_MS,
      mapUnavailableFailure: () => createMoonshotFailure(this.#platform, "unavailable"),
    })
  }

  async #retrieve(signal: AbortSignal): Promise<ProviderStatusPayload> {
    if (signal.aborted) throw createAbortError()

    let apiKey: string | undefined
    try {
      apiKey = await this.#credentials.resolveApiKey(signal)
    } catch (error) {
      if (signal.aborted || isAbortError(error)) throw createAbortError()
      throw createMoonshotFailure(this.#platform, "credentialMissing")
    }
    if (signal.aborted) throw createAbortError()
    if (apiKey === undefined || apiKey.trim().length === 0) {
      throw createMoonshotFailure(this.#platform, "credentialMissing")
    }

    const balance = await fetchMoonshotBalance({
      platform: this.#platform,
      apiKey,
      signal,
      fetch: this.#fetch,
    })
    if (signal.aborted) throw createAbortError()

    return {
      pillText: formatMoonshotPill(balance, this.#platform),
      detailText: formatMoonshotDetails(balance, this.#platform),
    }
  }
}
