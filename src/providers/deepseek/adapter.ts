import {
  createAbortError,
  type FetchStatusInput,
  isAbortError,
  type ProviderAdapter,
  type ProviderStatusPayload,
  withRetrievalGuard,
} from "../../core/index.ts"
import { fetchDeepSeekBalance } from "./client.ts"
import { DEEPSEEK_BALANCE_TIMEOUT_MS, DEEPSEEK_PROVIDER_ID } from "./constants.ts"
import { createDeepSeekFailure } from "./errors.ts"
import { formatDeepSeekDetails, formatDeepSeekPill } from "./format.ts"
import type { DeepSeekAdapterDependencies } from "./ports.ts"

/**
 * The built-in DeepSeek balance adapter for the official `deepseek` provider.
 */
export class DeepSeekBalanceAdapter implements ProviderAdapter {
  /** The official OpenCode provider identifier this adapter serves. */
  readonly providerID = DEEPSEEK_PROVIDER_ID
  readonly #dependencies: DeepSeekAdapterDependencies

  /**
   * @param dependencies - Injected credential source and HTTP transport.
   */
  constructor(dependencies: DeepSeekAdapterDependencies) {
    this.#dependencies = dependencies
  }

  /**
   * Retrieves the active account balance and formats the display payload.
   *
   * The whole retrieval, including credential resolution, is bounded by the provider
   * timeout even if the injected transport ignores abort. Caller cancellation rejects
   * with an abort error; a timeout rejects with the safe unavailable failure.
   *
   * @param input - The retrieval request; `input.signal` cancels the retrieval.
   * @returns Display-ready pill and detail text for the active DeepSeek account.
   * @throws A safe `ProviderAdapterError` on expected failures, or an abort error when cancelled.
   */
  async fetchStatus(input: FetchStatusInput): Promise<ProviderStatusPayload> {
    return withRetrievalGuard(input.signal, (signal) => this.#retrieve(signal), {
      timeoutMs: DEEPSEEK_BALANCE_TIMEOUT_MS,
      mapUnavailableFailure: () => createDeepSeekFailure("unavailable"),
    })
  }

  async #retrieve(signal: AbortSignal): Promise<ProviderStatusPayload> {
    if (signal.aborted) throw createAbortError()

    let apiKey: string | undefined
    try {
      apiKey = await this.#dependencies.credentials.resolveApiKey(signal)
    } catch (error) {
      if (signal.aborted || isAbortError(error)) throw createAbortError()
      throw createDeepSeekFailure("credentialMissing")
    }
    if (signal.aborted) throw createAbortError()
    if (apiKey === undefined || apiKey.trim().length === 0) {
      throw createDeepSeekFailure("credentialMissing")
    }

    const balance = await fetchDeepSeekBalance({
      apiKey,
      signal,
      fetch: this.#dependencies.fetch,
    })
    if (signal.aborted) throw createAbortError()

    return {
      pillText: formatDeepSeekPill(balance),
      detailText: formatDeepSeekDetails(balance),
    }
  }
}
