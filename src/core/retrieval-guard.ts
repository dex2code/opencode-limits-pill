import { createAbortError, isAbortError, type ProviderAdapterError } from "./errors"

/**
 * The injected configuration of one retrieval guard.
 */
export interface RetrievalGuardOptions {
  /** The hard upper bound in milliseconds for the whole retrieval. */
  readonly timeoutMs: number
  /** Builds the safe failure used when the retrieval times out or the transport ignores abort. */
  readonly mapUnavailableFailure: () => ProviderAdapterError
}

/**
 * Bounds one provider retrieval — credential resolution included — by a hard timeout even
 * if the injected transport ignores abort.
 *
 * Caller cancellation rejects with an abort error and stays invisible to the state machine;
 * a timeout rejects with the safe unavailable failure built by `mapUnavailableFailure`.
 * When the guard wins the race against the retrieval, the losing rejection is swallowed so
 * it never becomes an unhandled rejection.
 *
 * @param callerSignal - The caller's cancellation signal.
 * @param retrieve - The retrieval to bound; it receives the guard's own abort signal.
 * @param options - The timeout bound and the unavailable-failure factory.
 * @returns Whatever the retrieval resolved with, if it beat the guard.
 * @throws An abort error when cancelled, or the mapped unavailable failure on timeout.
 */
export async function withRetrievalGuard<T>(
  callerSignal: AbortSignal,
  retrieve: (signal: AbortSignal) => Promise<T>,
  options: RetrievalGuardOptions,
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
    rejectGuard?.(options.mapUnavailableFailure())
  }, options.timeoutMs)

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
    if (timedOut) throw options.mapUnavailableFailure()
    if (isAbortError(error)) throw options.mapUnavailableFailure()
    throw error
  } finally {
    clearTimeout(timer)
    callerSignal.removeEventListener("abort", onCallerAbort)
  }
}
