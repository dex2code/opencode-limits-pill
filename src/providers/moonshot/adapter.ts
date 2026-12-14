import {
  type FetchStatusInput,
  isAbortError,
  type ProviderAdapter,
  type ProviderStatusPayload,
} from "../../core/index.ts"
import { fetchMoonshotBalance } from "./client.ts"
import { MOONSHOT_BALANCE_TIMEOUT_MS } from "./constants.ts"
import { createAbortError, createMoonshotFailure } from "./errors.ts"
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
    return this.#withRetrievalGuard(input.signal, (signal) => this.#retrieve(signal))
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

  async #withRetrievalGuard<T>(
    callerSignal: AbortSignal,
    retrieve: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    if (callerSignal.aborted) throw createAbortError()

    const controller = new AbortController()
    let callerAborted = false
    let timedOut = false
    let rejectGuard: ((error: unknown) => void) | undefined

    const guard = new Promise<never>((_resolve, reject) => {
      rejectGuard = reject
    })

    const onCallerAbort = () => {
      callerAborted = true
      controller.abort()
      rejectGuard?.(createAbortError())
    }

    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
      rejectGuard?.(createMoonshotFailure(this.#platform, "unavailable"))
    }, MOONSHOT_BALANCE_TIMEOUT_MS)

    callerSignal.addEventListener("abort", onCallerAbort, { once: true })

    const retrieval = retrieve(controller.signal)
    // If the guard wins the race, a late transport/lookup rejection must not become unhandled.
    void retrieval.catch(() => undefined)

    try {
      const result = await Promise.race([retrieval, guard])
      if (callerAborted || callerSignal.aborted) throw createAbortError()
      return result
    } catch (error) {
      if (callerAborted || callerSignal.aborted) throw createAbortError()
      if (timedOut) throw createMoonshotFailure(this.#platform, "unavailable")
      if (isAbortError(error)) throw createMoonshotFailure(this.#platform, "unavailable")
      throw error
    } finally {
      clearTimeout(timer)
      callerSignal.removeEventListener("abort", onCallerAbort)
    }
  }
}
