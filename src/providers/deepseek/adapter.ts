import {
  type FetchStatusInput,
  isAbortError,
  type ProviderAdapter,
  type ProviderStatusPayload,
} from "../../core/index.ts"
import { fetchDeepSeekBalance } from "./client.ts"
import { DEEPSEEK_BALANCE_TIMEOUT_MS, DEEPSEEK_PROVIDER_ID } from "./constants.ts"
import { createAbortError, createDeepSeekFailure } from "./errors.ts"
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
    return this.#withRetrievalGuard(input.signal, (signal) => this.#retrieve(signal))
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
      rejectGuard?.(createDeepSeekFailure("unavailable"))
    }, DEEPSEEK_BALANCE_TIMEOUT_MS)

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
      if (timedOut) throw createDeepSeekFailure("unavailable")
      if (isAbortError(error)) throw createDeepSeekFailure("unavailable")
      throw error
    } finally {
      clearTimeout(timer)
      callerSignal.removeEventListener("abort", onCallerAbort)
    }
  }
}
