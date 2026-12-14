import type {
  Clock,
  ProviderStatusClient,
  ProviderStatusResult,
  Scheduler,
} from "../../src/core/index.ts"

/**
 * One scheduled callback in a manual scheduler.
 */
export interface ScheduledTask {
  readonly milliseconds: number
  readonly callback: () => void
  cancelled: boolean
  ran: boolean
}

/**
 * A deterministic scheduler for controller and dialog tests.
 */
export class ManualScheduler implements Scheduler {
  readonly tasks: ScheduledTask[] = []

  after(milliseconds: number, callback: () => void): () => void {
    const task: ScheduledTask = { milliseconds, callback, cancelled: false, ran: false }
    this.tasks.push(task)
    return () => {
      task.cancelled = true
    }
  }

  get active(): readonly ScheduledTask[] {
    return this.tasks.filter((task) => !task.cancelled && !task.ran)
  }

  runNext(): void {
    const task = this.active[0]
    if (task === undefined) throw new Error("No scheduled task to run.")
    task.ran = true
    task.callback()
  }
}

/**
 * A controllable clock.
 */
export class ManualClock implements Clock {
  #now: number

  constructor(now = 0) {
    this.#now = now
  }

  now(): number {
    return this.#now
  }

  set(value: number): void {
    this.#now = value
  }

  advance(milliseconds: number): void {
    this.#now += milliseconds
  }
}

/**
 * A promise whose settlement the test controls.
 */
export interface Deferred<T> {
  readonly promise: Promise<T>
  resolve(value: T): void
  reject(reason?: unknown): void
}

/**
 * Creates a deferred promise.
 */
export function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

/**
 * A status handler receiving the request's abort signal.
 */
export type FakeStatusHandler = (
  input: { readonly providerID: string },
  signal: AbortSignal,
) => Promise<ProviderStatusResult>

/**
 * A scriptable status client that records fetch calls.
 */
export interface FakeStatusClient extends ProviderStatusClient {
  readonly calls: { readonly providerID: string; readonly signal: AbortSignal }[]
  readonly listCalls: number
}

/**
 * Creates a status client with a fixed catalog and a scripted handler.
 */
export function createFakeStatusClient(
  providerIDs: readonly string[],
  handler: FakeStatusHandler,
): FakeStatusClient {
  const calls: { readonly providerID: string; readonly signal: AbortSignal }[] = []
  let listCalls = 0

  return {
    get calls() {
      return calls
    },
    get listCalls() {
      return listCalls
    },
    async listProviders() {
      listCalls += 1
      return new Set(providerIDs)
    },
    async fetchStatus(input, options) {
      const signal = options?.signal ?? new AbortController().signal
      calls.push({ providerID: input.providerID, signal })
      return handler(input, signal)
    },
  }
}

/**
 * Lets promise callbacks run without using real timers.
 */
export async function flushMicrotasks(times = 5): Promise<void> {
  for (let index = 0; index < times; index += 1) await Promise.resolve()
}

/**
 * An error shaped like a cancellation.
 */
export function abortError(): Error {
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}
