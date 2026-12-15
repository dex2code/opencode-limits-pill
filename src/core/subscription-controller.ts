import { isAbortError, toErrorDetail } from "./errors.ts"
import type { ProviderStatusClient } from "./provider-status.ts"
import { normalizeRefreshIntervalSeconds } from "./settings.ts"
import {
  applyFetchFailure,
  applyFetchSuccess,
  hiddenState,
  retrievingState,
  type SubscriptionState,
} from "./subscription-state.ts"

/**
 * The identity of one active session/model/provider combination.
 */
export interface ActiveTarget {
  /** The routed session key, unique across servers. */
  readonly sessionKey: string
  /** The exact provider identifier from the selected model. */
  readonly providerID: string
  /** The selected model within the provider. */
  readonly modelID: string
  /** The selected model variant, when the host reports one. */
  readonly variant?: string
}

/**
 * The current time in epoch milliseconds.
 */
export interface Clock {
  /** The current time in epoch milliseconds. */
  now(): number
}

/**
 * Runs one callback after a delay and returns a cancellation function.
 */
export interface Scheduler {
  /** Runs the callback once after the delay and returns a cancellation function. */
  after(milliseconds: number, callback: () => void): () => void
}

/**
 * Reads the validated refresh interval in seconds.
 */
export type IntervalReader = () => number

/**
 * The injected dependencies of one subscription controller.
 */
export interface SubscriptionControllerOptions {
  /** The RPC-backed status client. */
  readonly client: ProviderStatusClient
  /** The target this controller belongs to. */
  readonly target: ActiveTarget
  /** Time source for `lastSuccessAt`. */
  readonly clock: Clock
  /** Timer source for the refresh schedule. */
  readonly scheduler: Scheduler
  /** Reads the current validated interval. */
  readonly intervalSeconds: IntervalReader
  /** Receives every state transition. */
  readonly onStateChange?: (state: SubscriptionState) => void
  /** Receives in-flight transitions of the retrieval attempt (true at start, false at settle). */
  readonly onInFlightChange?: (inFlight: boolean) => void
}

/**
 * Compares two active targets by every field that starts a new retrieval.
 */
export function targetsEqual(
  first: ActiveTarget | undefined,
  second: ActiveTarget | undefined,
): boolean {
  if (first === undefined || second === undefined) return first === second
  return (
    first.sessionKey === second.sessionKey &&
    first.providerID === second.providerID &&
    first.modelID === second.modelID &&
    first.variant === second.variant
  )
}

/**
 * Owns one target's status, refresh schedule, and stale/retry transitions.
 *
 * The controller has no timers of its own: it schedules through the injected `Scheduler`.
 * Disposing it aborts the in-flight request and cancels the pending refresh.
 */
export class SubscriptionController {
  readonly #options: SubscriptionControllerOptions
  #state: SubscriptionState = hiddenState()
  #started = false
  #disposed = false
  #inFlight = false
  #abortController: AbortController | undefined
  #cancelTimer: (() => void) | undefined

  /**
   * @param options - The target and its injected scheduling ports.
   */
  constructor(options: SubscriptionControllerOptions) {
    this.#options = options
  }

  /**
   * The current state.
   */
  get state(): SubscriptionState {
    return this.#state
  }

  /**
   * The target this controller belongs to.
   */
  get target(): ActiveTarget {
    return this.#options.target
  }

  /**
   * Starts the immediate first retrieval and the refresh schedule.
   */
  start(): void {
    if (this.#started || this.#disposed) return
    this.#started = true
    this.#setState(retrievingState())
    void this.#fetch()
  }

  /**
   * True while exactly one retrieval attempt (initial, scheduled, or user-triggered) is in flight.
   */
  get inFlight(): boolean {
    return this.#inFlight
  }

  /**
   * Starts an immediate retrieval attempt (user-triggered refresh).
   *
   * A no-op when the controller was not started, is disposed, or an attempt is already in flight —
   * concurrent attempts are impossible. Cancels the pending scheduled refresh; the next scheduled
   * refresh is measured from this attempt's completion.
   */
  refresh(): void {
    if (!this.#started || this.#disposed || this.#inFlight) return
    this.#cancelTimer?.()
    this.#cancelTimer = undefined
    void this.#fetch()
  }

  /**
   * Applies a new interval to a pending schedule. An in-flight request reschedules after it
   * settles, so overlapping requests remain impossible.
   */
  reschedule(): void {
    if (!this.#started || this.#disposed || this.#inFlight) return
    this.#scheduleNext()
  }

  /**
   * Aborts the request, cancels the timer, and discards every later result.
   */
  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    this.#cancelTimer?.()
    this.#cancelTimer = undefined
    this.#abortController?.abort()
    this.#abortController = undefined
  }

  async #fetch(): Promise<void> {
    if (this.#disposed || this.#inFlight) return

    this.#inFlight = true
    this.#options.onInFlightChange?.(true)
    const abortController = new AbortController()
    this.#abortController = abortController

    try {
      const result = await this.#options.client.fetchStatus(
        { providerID: this.#options.target.providerID },
        { signal: abortController.signal },
      )

      if (this.#disposed || abortController.signal.aborted) return

      if (result.status === "loaded") {
        const { pillText, detailText, detailTitle } = result
        this.#setState(
          applyFetchSuccess(
            this.#state,
            detailTitle === undefined
              ? { pillText, detailText }
              : { pillText, detailText, detailTitle },
            this.#options.clock.now(),
          ),
        )
      } else if (result.status === "failed") {
        this.#setState(applyFetchFailure(this.#state, result.error))
      } else {
        this.#started = false
        this.#setState(hiddenState())
      }
    } catch (error) {
      if (this.#disposed || abortController.signal.aborted || isAbortError(error)) return
      this.#setState(applyFetchFailure(this.#state, toErrorDetail(error)))
    } finally {
      if (this.#abortController === abortController) this.#abortController = undefined
      this.#inFlight = false
      this.#options.onInFlightChange?.(false)
      if (this.#started && !this.#disposed) this.#scheduleNext()
    }
  }

  #scheduleNext(): void {
    this.#cancelTimer?.()
    const seconds = normalizeRefreshIntervalSeconds(this.#options.intervalSeconds())
    this.#cancelTimer = this.#options.scheduler.after(seconds * 1000, () => {
      this.#cancelTimer = undefined
      void this.#fetch()
    })
  }

  #setState(next: SubscriptionState): void {
    this.#state = next
    this.#options.onStateChange?.(next)
  }
}
