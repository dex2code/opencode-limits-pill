import {
  createAbortError,
  type FetchStatusInput,
  isAbortError,
  type ProviderAdapter,
  type ProviderStatusPayload,
  withRetrievalGuard,
} from "../../core/index.ts"
import { fetchZaiCodingPlanUsage } from "./client.ts"
import { ZAI_CODING_PLAN_PROVIDER_ID, ZAI_CODING_PLAN_USAGE_TIMEOUT_MS } from "./constants.ts"
import { createZaiCodingPlanFailure } from "./errors.ts"
import {
  formatZaiCodingPlanDetails,
  formatZaiCodingPlanPill,
  formatZaiCodingPlanTitle,
} from "./format.ts"
import type { ZaiCodingPlanAdapterDependencies } from "./ports.ts"

/**
 * The built-in Z.AI Coding Plan adapter for the official `zai-coding-plan` provider.
 */
export class ZaiCodingPlanUsageAdapter implements ProviderAdapter {
  /** The official OpenCode provider identifier this adapter serves. */
  readonly providerID = ZAI_CODING_PLAN_PROVIDER_ID
  readonly #dependencies: ZaiCodingPlanAdapterDependencies

  /**
   * @param dependencies - Injected credential source, HTTP transport, and clock.
   */
  constructor(dependencies: ZaiCodingPlanAdapterDependencies) {
    this.#dependencies = dependencies
  }

  /**
   * Retrieves the active account's quota windows and formats the display payload.
   *
   * The whole retrieval, including credential resolution, is bounded by the provider
   * timeout even if the injected transport ignores abort. Caller cancellation rejects
   * with an abort error; a timeout rejects with the safe unavailable failure.
   *
   * @param input - The retrieval request; `input.signal` cancels the retrieval.
   * @returns Display-ready pill text, modal title, and modal breakdown.
   * @throws A safe `ProviderAdapterError` on expected failures, or an abort error when cancelled.
   */
  async fetchStatus(input: FetchStatusInput): Promise<ProviderStatusPayload> {
    return withRetrievalGuard(input.signal, (signal) => this.#retrieve(signal), {
      timeoutMs: ZAI_CODING_PLAN_USAGE_TIMEOUT_MS,
      mapUnavailableFailure: () => createZaiCodingPlanFailure("unavailable"),
    })
  }

  async #retrieve(signal: AbortSignal): Promise<ProviderStatusPayload> {
    if (signal.aborted) throw createAbortError()

    let apiKey: string | undefined
    try {
      apiKey = await this.#dependencies.credentials.resolveApiKey(signal)
    } catch (error) {
      if (signal.aborted || isAbortError(error)) throw createAbortError()
      throw createZaiCodingPlanFailure("credentialMissing")
    }
    if (signal.aborted) throw createAbortError()
    if (apiKey === undefined || apiKey.trim().length === 0) {
      throw createZaiCodingPlanFailure("credentialMissing")
    }

    const nowMs = this.#dependencies.clock()
    const usage = await fetchZaiCodingPlanUsage({
      apiKey,
      signal,
      fetch: this.#dependencies.fetch,
    })
    if (signal.aborted) throw createAbortError()

    return {
      pillText: formatZaiCodingPlanPill(usage),
      detailText: formatZaiCodingPlanDetails(usage, nowMs),
      detailTitle: formatZaiCodingPlanTitle(usage.tier),
    }
  }
}
