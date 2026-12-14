import {
  MOONSHOT_AI_CN,
  MOONSHOT_AI_GLOBAL,
  type MoonshotAdapterDependencies,
  type MoonshotCredentialSource,
  type MoonshotFetch,
  type MoonshotFetchOptions,
  type MoonshotFetchResponse,
  type MoonshotPlatform,
} from "../../src/providers/moonshot/index.ts"

/**
 * The two production platform configurations, in catalog order.
 */
export const moonshotPlatforms: readonly MoonshotPlatform[] = [MOONSHOT_AI_GLOBAL, MOONSHOT_AI_CN]

/**
 * One recorded HTTP request made through a fake Moonshot transport.
 */
export interface RecordedMoonshotRequest {
  readonly url: string
  readonly method: MoonshotFetchOptions["method"]
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
}

/**
 * A handler for a scripted Moonshot transport response.
 */
export type MoonshotTransportHandler = (
  request: RecordedMoonshotRequest,
) => Promise<MoonshotFetchResponse>

/**
 * A recording transport around a scripted handler.
 */
export interface RecordingMoonshotTransport {
  readonly calls: RecordedMoonshotRequest[]
  readonly fetch: MoonshotFetch
}

/**
 * Creates a Moonshot transport that records every request and delegates to the handler.
 */
export function createRecordingTransport(
  handler: MoonshotTransportHandler,
): RecordingMoonshotTransport {
  const calls: RecordedMoonshotRequest[] = []
  const fetch: MoonshotFetch = async (url, init) => {
    const request: RecordedMoonshotRequest = {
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
export function jsonResponse(body: unknown, status = 200): MoonshotFetchResponse {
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
): MoonshotFetchResponse {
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
export function hangingResponse(): Promise<MoonshotFetchResponse> {
  return new Promise<MoonshotFetchResponse>(() => undefined)
}

/**
 * Creates a response that waits until its signal aborts, then rejects with AbortError.
 */
export function abortableHangingFetch(signal: AbortSignal): Promise<MoonshotFetchResponse> {
  return new Promise<MoonshotFetchResponse>((_resolve, reject) => {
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
export interface FakeMoonshotCredentialSource extends MoonshotCredentialSource {
  readonly calls: AbortSignal[]
  apiKey: string | undefined
}

/**
 * Creates a mutable fake credential source.
 */
export function createFakeCredentialSource(
  initialApiKey: string | undefined = "test-moonshot-key",
): FakeMoonshotCredentialSource {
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
 * One wire-format balance figure set used by tests.
 */
export interface WireBalanceFigures {
  readonly available_balance: number
  readonly voucher_balance: number
  readonly cash_balance: number
}

/**
 * Creates the default wire-format balance figures from the documented response example.
 */
export function wireBalance(overrides: Partial<WireBalanceFigures> = {}): WireBalanceFigures {
  return {
    available_balance: 49.58894,
    voucher_balance: 46.58893,
    cash_balance: 3.00001,
    ...overrides,
  }
}

/**
 * A wire-format Moonshot balance response.
 */
export interface WireBalanceResponse {
  readonly code: unknown
  readonly data: unknown
  readonly scode?: unknown
  readonly status?: unknown
}

/**
 * Creates a wire-format Moonshot balance response matching the documented example.
 */
export function balanceResponse(
  figures: Partial<WireBalanceFigures> = {},
  overrides: Partial<Omit<WireBalanceResponse, "data">> = {},
): WireBalanceResponse {
  return {
    code: 0,
    data: wireBalance(figures),
    scode: "0x0",
    status: true,
    ...overrides,
  }
}

/**
 * Moonshot adapter dependencies plus handles on the fakes behind them.
 */
export interface MoonshotTestDependencies extends MoonshotAdapterDependencies {
  readonly credentials: FakeMoonshotCredentialSource
  readonly transport: RecordingMoonshotTransport
}

/**
 * Creates Moonshot adapter dependencies around a fake credential source and transport.
 */
export function createMoonshotTestDependencies(
  platform: MoonshotPlatform,
  options: {
    readonly apiKey?: string | undefined
    readonly handler?: MoonshotTransportHandler
  } = {},
): MoonshotTestDependencies {
  const credentials = createFakeCredentialSource()
  credentials.apiKey = Object.hasOwn(options, "apiKey") ? options.apiKey : "test-moonshot-key"
  const transport = createRecordingTransport(
    options.handler ?? (async () => jsonResponse(balanceResponse())),
  )
  return { platform, credentials, fetch: transport.fetch, transport }
}

/**
 * Creates an error shaped like a cancellation.
 */
export function createAbortError(): Error {
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}
