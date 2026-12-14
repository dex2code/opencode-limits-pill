import type {
  DeepSeekCredentialSource,
  DeepSeekFetch,
  DeepSeekFetchOptions,
  DeepSeekFetchResponse,
} from "../../src/providers/deepseek/index.ts"

/**
 * One recorded HTTP request made through a fake DeepSeek transport.
 */
export interface RecordedDeepSeekRequest {
  readonly url: string
  readonly method: DeepSeekFetchOptions["method"]
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
}

/**
 * A handler for a scripted DeepSeek transport response.
 */
export type DeepSeekTransportHandler = (
  request: RecordedDeepSeekRequest,
) => Promise<DeepSeekFetchResponse>

/**
 * A recording transport around a scripted handler.
 */
export interface RecordingDeepSeekTransport {
  readonly calls: RecordedDeepSeekRequest[]
  readonly fetch: DeepSeekFetch
}

/**
 * Creates a DeepSeek transport that records every request and delegates to the handler.
 */
export function createRecordingTransport(
  handler: DeepSeekTransportHandler,
): RecordingDeepSeekTransport {
  const calls: RecordedDeepSeekRequest[] = []
  const fetch: DeepSeekFetch = async (url, init) => {
    const request: RecordedDeepSeekRequest = {
      url,
      method: init.method,
      headers: { ...init.headers },
      signal: init.signal,
    }
    calls.push(request)
    return handler(request)
  }
  return { calls, fetch }
}

/**
 * Creates a response object with a JSON body.
 */
export function jsonResponse(body: unknown, status = 200): DeepSeekFetchResponse {
  return {
    status,
    async json() {
      return body
    },
  }
}

/**
 * Creates a response whose JSON body fails to parse.
 */
export function invalidJsonResponse(
  status = 200,
  error: unknown = new SyntaxError("bad json"),
): DeepSeekFetchResponse {
  return {
    status,
    async json() {
      throw error
    },
  }
}

/**
 * Creates a response that never settles and ignores abort signals.
 */
export function hangingResponse(): Promise<DeepSeekFetchResponse> {
  return new Promise<DeepSeekFetchResponse>(() => undefined)
}

/**
 * Creates a response that waits until its signal aborts, then rejects with AbortError.
 */
export function abortableHangingFetch(signal: AbortSignal): Promise<DeepSeekFetchResponse> {
  return new Promise<DeepSeekFetchResponse>((_resolve, reject) => {
    if (signal.aborted) {
      reject(createAbortError())
      return
    }
    signal.addEventListener("abort", () => reject(createAbortError()), { once: true })
  })
}

/**
 * A mutable fake credential source that records every resolution attempt.
 */
export interface FakeDeepSeekCredentialSource extends DeepSeekCredentialSource {
  readonly calls: AbortSignal[]
  apiKey: string | undefined
}

/**
 * Creates a mutable fake credential source.
 */
export function createFakeCredentialSource(
  initialApiKey: string | undefined = "test-deepseek-key",
): FakeDeepSeekCredentialSource {
  const calls: AbortSignal[] = []
  return {
    calls,
    apiKey: initialApiKey,
    async resolveApiKey(signal: AbortSignal) {
      calls.push(signal)
      if (signal.aborted) throw createAbortError()
      return this.apiKey
    },
  }
}

/**
 * One wire-format balance entry used by tests.
 */
export interface WireBalanceEntry {
  readonly currency: string
  readonly total_balance: string
  readonly granted_balance: string
  readonly topped_up_balance: string
}

/**
 * Creates the default wire-format balance entry.
 */
export function wireEntry(overrides: Partial<WireBalanceEntry> = {}): WireBalanceEntry {
  return {
    currency: "USD",
    total_balance: "110.00",
    granted_balance: "10.00",
    topped_up_balance: "100.00",
    ...overrides,
  }
}

/**
 * Creates a wire-format DeepSeek balance response.
 */
export function balanceResponse(
  entries: readonly WireBalanceEntry[] = [wireEntry()],
  isAvailable = true,
): { is_available: boolean; balance_infos: readonly WireBalanceEntry[] } {
  return {
    is_available: isAvailable,
    balance_infos: entries,
  }
}

/**
 * Creates an error shaped like a cancellation.
 */
export function createAbortError(): Error {
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}
