import {
  type ProviderAdapter,
  ProviderAdapterError,
  type ProviderStatusPayload,
} from "../../src/core/index.ts"

/**
 * The fixture adapter's controllable behaviors.
 */
export type TestAdapterMode = "success" | "fail" | "slow" | "fail-once" | "fail-after-success"

/**
 * Options accepted by the non-production fixture adapter.
 */
export interface TestAdapterOptions {
  readonly providerID: string
  readonly mode: TestAdapterMode
  readonly pillText: string
  readonly detailText: string
  readonly errorMessage: string
  readonly slowMs: number
  readonly secret?: string
}

const MODES: readonly TestAdapterMode[] = [
  "success",
  "fail",
  "slow",
  "fail-once",
  "fail-after-success",
]

/**
 * Parses plugin options into a complete fixture adapter configuration.
 */
export function parseTestAdapterOptions(
  options: Readonly<Record<string, unknown>>,
): TestAdapterOptions {
  const providerID = readString(options.providerID) ?? "fixture"
  const modeValue = readString(options.mode)
  const mode = MODES.includes(modeValue as TestAdapterMode)
    ? (modeValue as TestAdapterMode)
    : "success"
  const slowMs = typeof options.slowMs === "number" && options.slowMs >= 0 ? options.slowMs : 1_000
  const secret = readString(options.secret)
  const errorMessage =
    typeof options.errorMessage === "string" ? options.errorMessage : "Simulated provider failure"

  return {
    providerID,
    mode,
    pillText: readString(options.pillText) ?? "42% left",
    detailText:
      readString(options.detailText) ?? "Hourly limit: 42% remaining\nResets in 35 minutes",
    errorMessage,
    slowMs,
    ...(secret === undefined ? {} : { secret }),
  }
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined
}

/**
 * A non-production adapter used by the contract suite, server tests, and manual quickstart.
 *
 * It records each attempt so the quickstart can observe retries. It is never included in the
 * published package.
 */
export class TestAdapter implements ProviderAdapter {
  readonly providerID: string
  readonly #options: TestAdapterOptions
  #attempts = 0

  constructor(options: Partial<TestAdapterOptions> = {}) {
    this.#options = {
      providerID: options.providerID ?? "fixture",
      mode: options.mode ?? "success",
      pillText: options.pillText ?? "42% left",
      detailText: options.detailText ?? "Hourly limit: 42% remaining\nResets in 35 minutes",
      errorMessage: options.errorMessage ?? "Simulated provider failure",
      slowMs: options.slowMs ?? 1_000,
      ...(options.secret === undefined ? {} : { secret: options.secret }),
    }
    this.providerID = this.#options.providerID
  }

  /**
   * The number of fetch attempts. Test-only.
   */
  attemptCount(): number {
    return this.#attempts
  }

  async fetchStatus(input: { readonly signal: AbortSignal }): Promise<ProviderStatusPayload> {
    this.#attempts += 1
    const attempt = this.#attempts
    const { mode } = this.#options

    if (input.signal.aborted) throw abortError()

    if (mode === "slow") {
      await delay(this.#options.slowMs, input.signal)
      return this.#payload()
    }

    if (mode === "fail") throw this.#failure()
    if (mode === "fail-once" && attempt === 1) throw this.#failure()
    if (mode === "fail-after-success" && attempt === 2) throw this.#failure()

    return this.#payload()
  }

  #payload(): ProviderStatusPayload {
    return { pillText: this.#options.pillText, detailText: this.#options.detailText }
  }

  #failure(): ProviderAdapterError {
    return new ProviderAdapterError(this.#options.errorMessage, { code: "fixture.failure" })
  }
}

function delay(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError())
      return
    }

    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, milliseconds)

    const onAbort = () => {
      clearTimeout(timer)
      reject(abortError())
    }

    signal.addEventListener("abort", onAbort, { once: true })
  })
}

function abortError(): Error {
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}
