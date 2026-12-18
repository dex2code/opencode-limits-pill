import { afterEach, describe, expect, it, vi } from "vitest"
import { ProviderAdapterError } from "../../../../src/core/index.ts"
import {
  ZAI_CODING_PLAN_USAGE_URL,
  ZAI_FAILURE_CODES,
  ZAI_FAILURE_MESSAGES,
} from "../../../../src/providers/zai-coding-plan/constants.ts"
import {
  createZaiCodingPlanAdapter,
  ZAI_CODING_PLAN_USAGE_TIMEOUT_MS,
} from "../../../../src/providers/zai-coding-plan/index.ts"
import {
  createAbortError,
  createFakeCredentialSource,
  createRecordingTransport,
  hangingResponse,
  jsonResponse,
  liveQuotaResponse,
  quotaEnvelope,
  quotaFailureEnvelope,
  weeklyEntry,
} from "../../../helpers/zai-coding-plan.ts"

const secret = "zai-failure-secret"
const rawMarker = "RAW_FAILURE_BODY"
const chineseMsg = "身份验证失败。"

async function captureAdapterError(action: () => Promise<unknown>): Promise<ProviderAdapterError> {
  try {
    await action()
  } catch (error) {
    if (error instanceof ProviderAdapterError) return error
    throw error
  }
  throw new Error("Expected the retrieval to fail.")
}

function makeAdapter(
  options: {
    readonly apiKey?: string | undefined
    readonly handler?: Parameters<typeof createRecordingTransport>[0]
    readonly lookupFailure?: boolean
  } = {},
) {
  const credentials = createFakeCredentialSource()
  credentials.apiKey = Object.hasOwn(options, "apiKey") ? options.apiKey : secret
  const transport = createRecordingTransport(
    options.handler ?? (async () => jsonResponse(liveQuotaResponse())),
  )
  const adapter = createZaiCodingPlanAdapter({
    credentials: options.lookupFailure
      ? {
          async resolveApiKey() {
            throw new Error(`credential lookup failed ${secret} ${rawMarker}`)
          },
        }
      : credentials,
    clock: () => 1_000_000,
    fetch: transport.fetch,
  })
  return { adapter, credentials, transport }
}

afterEach(() => {
  vi.useRealTimers()
})

describe("ZaiCodingPlanUsageAdapter failures and security", () => {
  it("reports the missing-key message when no active credential is available", async () => {
    const { adapter, transport } = makeAdapter({ apiKey: undefined })
    const error = await captureAdapterError(() =>
      adapter.fetchStatus({ signal: new AbortController().signal }),
    )

    expect(error.message).toBe(ZAI_FAILURE_MESSAGES.credentialMissing)
    expect(error.code).toBe(ZAI_FAILURE_CODES.credentialMissing)
    expect(error.cause).toBeUndefined()
    expect(transport.calls).toHaveLength(0)
  })

  it("treats a blank credential or credential lookup failure as missing", async () => {
    const blank = makeAdapter({ apiKey: "   " })
    expect(
      (
        await captureAdapterError(() =>
          blank.adapter.fetchStatus({ signal: new AbortController().signal }),
        )
      ).message,
    ).toBe(ZAI_FAILURE_MESSAGES.credentialMissing)

    const failing = makeAdapter({ lookupFailure: true })
    const error = await captureAdapterError(() =>
      failing.adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    expect(error.message).toBe(ZAI_FAILURE_MESSAGES.credentialMissing)
    expect(error.cause).toBeUndefined()
    expect(error.message).not.toContain(secret)
    expect(error.message).not.toContain(rawMarker)
  })

  it("maps envelope key rejection and plan-less keys inside HTTP 200", async () => {
    const rejected = makeAdapter({
      handler: async () => jsonResponse(quotaFailureEnvelope(1000, chineseMsg)),
    })
    const rejectedError = await captureAdapterError(() =>
      rejected.adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    expect(rejectedError.message).toBe(ZAI_FAILURE_MESSAGES.credentialRejected)
    expect(rejectedError.code).toBe(ZAI_FAILURE_CODES.credentialRejected)
    expect(rejectedError.cause).toBeUndefined()
    expect(rejectedError.message).not.toContain(chineseMsg)

    const noPlan = makeAdapter({ handler: async () => jsonResponse(quotaFailureEnvelope(1113)) })
    const noPlanError = await captureAdapterError(() =>
      noPlan.adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    expect(noPlanError.message).toBe(ZAI_FAILURE_MESSAGES.noPlan)
    expect(noPlanError.code).toBe(ZAI_FAILURE_CODES.noPlan)
  })

  it("reports a validated non-success envelope code as the code-bearing failure", async () => {
    const unknown = makeAdapter({ handler: async () => jsonResponse(quotaFailureEnvelope(999)) })
    const error = await captureAdapterError(() =>
      unknown.adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    expect(error.message).toBe(ZAI_FAILURE_MESSAGES.providerErrorCode(999))
    expect(error.code).toBe(ZAI_FAILURE_CODES.providerErrorCode)
    expect(error.cause).toBeUndefined()
    expect(error.message).not.toContain(secret)

    const damaged = makeAdapter({
      handler: async () => jsonResponse(quotaEnvelope({ limits: [weeklyEntry()] })),
    })
    expect(
      (
        await captureAdapterError(() =>
          damaged.adapter.fetchStatus({ signal: new AbortController().signal }),
        )
      ).message,
    ).toBe(ZAI_FAILURE_MESSAGES.unexpectedResponse)
  })

  it.each([
    [401, ZAI_FAILURE_MESSAGES.credentialRejected, ZAI_FAILURE_CODES.credentialRejected],
    [403, ZAI_FAILURE_MESSAGES.credentialRejected, ZAI_FAILURE_CODES.credentialRejected],
    [429, ZAI_FAILURE_MESSAGES.rateLimited, ZAI_FAILURE_CODES.rateLimited],
    [500, ZAI_FAILURE_MESSAGES.unavailable, ZAI_FAILURE_CODES.unavailable],
    [503, ZAI_FAILURE_MESSAGES.unavailable, ZAI_FAILURE_CODES.unavailable],
    [400, ZAI_FAILURE_MESSAGES.unexpectedStatus(400), ZAI_FAILURE_CODES.unexpectedStatus],
    [404, ZAI_FAILURE_MESSAGES.unexpectedStatus(404), ZAI_FAILURE_CODES.unexpectedStatus],
  ])("maps HTTP %i to the safe failure contract", async (status, message, code) => {
    const { adapter } = makeAdapter({
      handler: async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, status),
    })
    const error = await captureAdapterError(() =>
      adapter.fetchStatus({ signal: new AbortController().signal }),
    )

    expect(error.message).toBe(message)
    expect(error.code).toBe(code)
    expect(error.cause).toBeUndefined()
    expect(`${error.message} ${String(error.cause)}`).not.toContain(secret)
    expect(`${error.message} ${String(error.cause)}`).not.toContain(rawMarker)
  })

  it("maps malformed responses, JSON parse failures, and network failures safely", async () => {
    const malformed = makeAdapter({
      handler: async () => jsonResponse({ success: true, code: 200 }),
    })
    expect(
      (
        await captureAdapterError(() =>
          malformed.adapter.fetchStatus({ signal: new AbortController().signal }),
        )
      ).message,
    ).toBe(ZAI_FAILURE_MESSAGES.unexpectedResponse)

    const invalidJson = makeAdapter({
      handler: async () => ({
        status: 200,
        async json(): Promise<unknown> {
          throw new SyntaxError(`${rawMarker} ${secret}`)
        },
      }),
    })
    const jsonError = await captureAdapterError(() =>
      invalidJson.adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    expect(jsonError.message).toBe(ZAI_FAILURE_MESSAGES.invalidJson)
    expect(jsonError.code).toBe(ZAI_FAILURE_CODES.invalidJson)
    expect(jsonError.cause).toBeUndefined()
    expect(jsonError.message).not.toContain(secret)
    expect(jsonError.message).not.toContain(rawMarker)

    const network = makeAdapter({
      handler: async () => {
        throw new TypeError(`network failed ${rawMarker} ${secret}`)
      },
    })
    const networkError = await captureAdapterError(() =>
      network.adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    expect(networkError.message).toBe(ZAI_FAILURE_MESSAGES.unavailable)
    expect(networkError.code).toBe(ZAI_FAILURE_CODES.unavailable)
    expect(networkError.cause).toBeUndefined()
  })

  it("times out a hanging transport at 10 seconds even when it ignores abort", async () => {
    vi.useFakeTimers()
    const { adapter, transport } = makeAdapter({
      handler: async () => hangingResponse(),
    })

    const request = adapter.fetchStatus({ signal: new AbortController().signal })
    const settled = captureAdapterError(() => request)
    await vi.advanceTimersByTimeAsync(ZAI_CODING_PLAN_USAGE_TIMEOUT_MS - 1)
    let settledEarly = false
    void settled.then(() => {
      settledEarly = true
    })
    await Promise.resolve()
    expect(settledEarly).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    const error = await settled
    expect(error.message).toBe(ZAI_FAILURE_MESSAGES.unavailable)
    expect(error.code).toBe(ZAI_FAILURE_CODES.unavailable)
    expect(transport.calls).toHaveLength(1)
    expect(transport.calls[0]?.signal.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("bounds a hanging credential lookup by the same timeout", async () => {
    vi.useFakeTimers()
    const adapter = createZaiCodingPlanAdapter({
      credentials: {
        resolveApiKey: async () => new Promise<string | undefined>(() => undefined),
      },
      clock: () => 1_000_000,
      fetch: createRecordingTransport(async () => jsonResponse(liveQuotaResponse())).fetch,
    })

    const request = adapter.fetchStatus({ signal: new AbortController().signal })
    const settled = captureAdapterError(() => request)
    await vi.advanceTimersByTimeAsync(ZAI_CODING_PLAN_USAGE_TIMEOUT_MS)
    const error = await settled

    expect(error.message).toBe(ZAI_FAILURE_MESSAGES.unavailable)
    expect(error.code).toBe(ZAI_FAILURE_CODES.unavailable)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("clears request timers and listeners after success and expected failure", async () => {
    vi.useFakeTimers()
    const success = makeAdapter()
    await expect(
      success.adapter.fetchStatus({ signal: new AbortController().signal }),
    ).resolves.toMatchObject({ pillText: "5h usage: 4%" })
    expect(vi.getTimerCount()).toBe(0)

    const failure = makeAdapter({ apiKey: undefined })
    await captureAdapterError(() =>
      failure.adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    expect(vi.getTimerCount()).toBe(0)
  })

  it("rejects caller abort before and during retrieval as AbortError, not a user failure", async () => {
    const before = makeAdapter()
    const beforeController = new AbortController()
    beforeController.abort()
    await expect(
      before.adapter.fetchStatus({ signal: beforeController.signal }),
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(before.credentials.calls).toHaveLength(0)
    expect(before.transport.calls).toHaveLength(0)

    const during = makeAdapter({
      handler: async (request) =>
        new Promise((_resolve, reject) => {
          request.signal.addEventListener("abort", () => reject(createAbortError()), {
            once: true,
          })
        }),
    })
    const controller = new AbortController()
    const request = during.adapter.fetchStatus({ signal: controller.signal })
    await Promise.resolve()
    await Promise.resolve()
    controller.abort()

    await expect(request).rejects.toMatchObject({ name: "AbortError" })
    expect(during.transport.calls[0]?.signal.aborted).toBe(true)
  })

  it("rejects caller abort while a credential lookup hangs, even if it ignores abort", async () => {
    const adapter = createZaiCodingPlanAdapter({
      credentials: {
        resolveApiKey: async () => new Promise<string | undefined>(() => undefined),
      },
      clock: () => 1_000_000,
      fetch: createRecordingTransport(async () => jsonResponse(liveQuotaResponse())).fetch,
    })
    const controller = new AbortController()
    const request = adapter.fetchStatus({ signal: controller.signal })
    controller.abort()

    await expect(request).rejects.toMatchObject({ name: "AbortError" })
  })

  it("uses the active credential on every call, observes removal, and never retries", async () => {
    const { adapter, credentials, transport } = makeAdapter({ apiKey: "first-key" })
    const signal = new AbortController().signal

    await adapter.fetchStatus({ signal })
    credentials.apiKey = "second-key"
    await adapter.fetchStatus({ signal })
    expect(transport.calls[0]?.headers.Authorization).toBe("first-key")
    expect(transport.calls[1]?.headers.Authorization).toBe("second-key")
    expect(transport.calls[1]?.url).toBe(ZAI_CODING_PLAN_USAGE_URL)

    credentials.apiKey = undefined
    const error = await captureAdapterError(() => adapter.fetchStatus({ signal }))
    expect(error.message).toBe(ZAI_FAILURE_MESSAGES.credentialMissing)
    expect(transport.calls).toHaveLength(2)

    const failing = makeAdapter({
      handler: async () => jsonResponse({}, 500),
    })
    await captureAdapterError(() =>
      failing.adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    expect(failing.transport.calls).toHaveLength(1)
  })

  it("never leaks the key, header, raw body, provider msg, or raw errors to output or console", async () => {
    const spies = [
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
    ]
    const { adapter } = makeAdapter({
      handler: async () => {
        throw new Error(`Authorization: ${secret} ${rawMarker} ${chineseMsg}`)
      },
    })

    const error = await captureAdapterError(() =>
      adapter.fetchStatus({ signal: new AbortController().signal }),
    )
    const serialized = `${error.name} ${error.message} ${error.code ?? ""} ${String(error.cause)}`
    expect(serialized).not.toContain(secret)
    expect(serialized).not.toContain("Authorization")
    expect(serialized).not.toContain(rawMarker)
    expect(serialized).not.toContain(chineseMsg)
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  })
})
