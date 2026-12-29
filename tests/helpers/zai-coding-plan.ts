import type {
  ZaiCodingPlanClock,
  ZaiCodingPlanCredentialSource,
  ZaiCodingPlanFetch,
  ZaiCodingPlanFetchOptions,
  ZaiCodingPlanFetchResponse,
} from "../../src/providers/zai-coding-plan/index.ts"

/**
 * The retrieval moment used by the deterministic reset-time fixtures: 2026-12-14 17:19 UTC.
 */
export const TEST_NOW_MS = Date.UTC(2026, 11, 14, 17, 19, 0)

/**
 * The 5-hour window reset used by the fixtures: 2026-12-14 19:34 UTC (in 2h 15m from TEST_NOW_MS).
 */
export const TEST_FIVE_HOUR_RESET_MS = Date.UTC(2026, 11, 14, 19, 34, 0)

/**
 * The weekly window reset used by the fixtures: 2026-12-16 22:37 UTC (in 2d 5h 18m from TEST_NOW_MS).
 */
export const TEST_WEEKLY_RESET_MS = Date.UTC(2026, 11, 16, 22, 37, 0)

/**
 * One recorded HTTP request made through a fake Z.AI transport.
 */
export interface RecordedZaiRequest {
  readonly url: string
  readonly method: ZaiCodingPlanFetchOptions["method"]
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
}

/**
 * A handler for a scripted Z.AI transport response.
 */
export type ZaiTransportHandler = (
  request: RecordedZaiRequest,
) => Promise<ZaiCodingPlanFetchResponse>

/**
 * A recording transport around a scripted handler.
 */
export interface RecordingZaiTransport {
  readonly calls: RecordedZaiRequest[]
  readonly fetch: ZaiCodingPlanFetch
}

/**
 * Creates a Z.AI transport that records every request and delegates to the handler.
 */
export function createRecordingTransport(handler: ZaiTransportHandler): RecordingZaiTransport {
  const calls: RecordedZaiRequest[] = []
  const fetch: ZaiCodingPlanFetch = async (url, init) => {
    const request: RecordedZaiRequest = {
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
export function jsonResponse(body: unknown, status = 200): ZaiCodingPlanFetchResponse {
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
): ZaiCodingPlanFetchResponse {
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
export function hangingResponse(): Promise<ZaiCodingPlanFetchResponse> {
  return new Promise<ZaiCodingPlanFetchResponse>(() => undefined)
}

/**
 * Creates a response that waits until its signal aborts, then rejects with AbortError.
 */
export function abortableHangingFetch(signal: AbortSignal): Promise<ZaiCodingPlanFetchResponse> {
  return new Promise<ZaiCodingPlanFetchResponse>((_resolve, reject) => {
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
export interface FakeZaiCredentialSource extends ZaiCodingPlanCredentialSource {
  readonly calls: AbortSignal[]
  apiKey: string | undefined
}

/**
 * Creates a mutable fake credential source.
 */
export function createFakeCredentialSource(
  initialApiKey: string | undefined = "test-zai-key",
): FakeZaiCredentialSource {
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
 * A fake clock frozen at one deterministic instant.
 */
export interface FakeZaiClock extends ZaiCodingPlanClock {
  nowMs: number
}

/**
 * Creates a fake clock frozen at the deterministic fixture instant.
 */
export function createFakeClock(nowMs: number = TEST_NOW_MS): FakeZaiClock {
  const clock = (() => clock.nowMs) as FakeZaiClock
  clock.nowMs = nowMs
  return clock
}

/**
 * One wire-format quota limit entry used by tests.
 */
export interface WireQuotaEntry {
  type: string
  unit: number
  number: number
  usage: number
  currentValue: number
  remaining: number
  percentage: number
  /** Absent on the wire before the window's first usage; undefined omits the reported value. */
  nextResetTime?: number | undefined
}

/**
 * Creates the default wire-format 5-hour window entry.
 */
export function fiveHourEntry(overrides: Partial<WireQuotaEntry> = {}): WireQuotaEntry {
  return {
    type: "CREDIT_LIMIT",
    unit: 3,
    number: 5,
    usage: 2000,
    currentValue: 98,
    remaining: 1901,
    percentage: 4,
    nextResetTime: TEST_FIVE_HOUR_RESET_MS,
    ...overrides,
  }
}

/**
 * Creates the default wire-format weekly window entry.
 */
export function weeklyEntry(overrides: Partial<WireQuotaEntry> = {}): WireQuotaEntry {
  return {
    type: "CREDIT_LIMIT",
    unit: 6,
    number: 1,
    usage: 10000,
    currentValue: 1757,
    remaining: 8242,
    percentage: 17,
    nextResetTime: TEST_WEEKLY_RESET_MS,
    ...overrides,
  }
}

/**
 * Creates a wire-format quota envelope around the given entries.
 */
export function quotaEnvelope(
  options: {
    level?: string | undefined
    limits?: readonly unknown[] | undefined
    success?: boolean
    code?: number
  } = {},
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    level: "level" in options ? options.level : "lite",
    limits: options.limits ?? [fiveHourEntry(), weeklyEntry()],
  }
  return {
    code: options.code ?? 200,
    msg: "Operation successful",
    success: options.success ?? true,
    data,
  }
}

/**
 * The live-shape fixture captured during research: tier `lite` with both windows.
 */
export function liveQuotaResponse(): Record<string, unknown> {
  return quotaEnvelope()
}

/**
 * The live wire response captured on 2026-12-29 inside an active 5-hour window in which no
 * chat request has happened yet: the 5-hour entry carries no `nextResetTime`, the weekly
 * entry does.
 */
export function liveQuotaResponseBeforeFirstUsage(): Record<string, unknown> {
  return {
    code: 200,
    msg: "Operation successful",
    data: {
      limits: [
        {
          type: "CREDIT_LIMIT",
          unit: 3,
          number: 5,
          usage: 2000,
          currentValue: 0,
          remaining: 2000,
          percentage: 0,
        },
        {
          type: "CREDIT_LIMIT",
          unit: 6,
          number: 1,
          usage: 10000,
          currentValue: 1281,
          remaining: 8718,
          percentage: 12,
          nextResetTime: 1798905316983,
        },
      ],
      level: "lite",
    },
    success: true,
  }
}

/**
 * Creates a wire-format quota failure envelope as Z.AI sends inside HTTP 200.
 */
export function quotaFailureEnvelope(
  code: number,
  msg = "身份验证失败。",
): Record<string, unknown> {
  return { code, msg, success: false, data: null }
}

/**
 * Creates an error shaped like a cancellation.
 */
export function createAbortError(): Error {
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}
