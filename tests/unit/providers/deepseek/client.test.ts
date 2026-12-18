import { describe, expect, it, vi } from "vitest"
import { ProviderAdapterError } from "../../../../src/core/index.ts"
import { fetchDeepSeekBalance } from "../../../../src/providers/deepseek/client.ts"
import {
  DEEPSEEK_ACCEPT_HEADER,
  DEEPSEEK_ACCEPT_VALUE,
  DEEPSEEK_AUTHORIZATION_HEADER,
  DEEPSEEK_BALANCE_METHOD,
  DEEPSEEK_BALANCE_URL,
  DEEPSEEK_FAILURE_CODES,
  DEEPSEEK_FAILURE_MESSAGES,
} from "../../../../src/providers/deepseek/constants.ts"
import {
  balanceResponse,
  createAbortError,
  createRecordingTransport,
  invalidJsonResponse,
  jsonResponse,
  wireEntry,
} from "../../../helpers/deepseek.ts"

const apiKey = "sk-test-secret"
const rawMarker = "RAW_RESPONSE_MARKER"

async function captureError(action: () => Promise<unknown>): Promise<ProviderAdapterError> {
  try {
    await action()
  } catch (error) {
    if (error instanceof ProviderAdapterError) return error
    throw error
  }
  throw new Error("Expected the retrieval to fail.")
}

describe("fetchDeepSeekBalance", () => {
  it("issues the fixed official GET with the bearer key and accept header", async () => {
    const transport = createRecordingTransport(async () =>
      jsonResponse(balanceResponse([wireEntry()], true)),
    )
    const signal = new AbortController().signal

    const balance = await fetchDeepSeekBalance({ apiKey, signal, fetch: transport.fetch })

    expect(balance.isAvailable).toBe(true)
    expect(balance.entries[0]?.totalBalance).toBe("110.00")
    expect(transport.calls).toHaveLength(1)
    const call = transport.calls[0]
    expect(call?.url).toBe(DEEPSEEK_BALANCE_URL)
    expect(call?.method).toBe(DEEPSEEK_BALANCE_METHOD)
    expect(call?.headers[DEEPSEEK_AUTHORIZATION_HEADER]).toBe(`Bearer ${apiKey}`)
    expect(call?.headers[DEEPSEEK_ACCEPT_HEADER]).toBe(DEEPSEEK_ACCEPT_VALUE)
    expect(call?.signal).toBe(signal)
  })

  it.each([
    [401, DEEPSEEK_FAILURE_MESSAGES.credentialRejected, DEEPSEEK_FAILURE_CODES.credentialRejected],
    [403, DEEPSEEK_FAILURE_MESSAGES.credentialRejected, DEEPSEEK_FAILURE_CODES.credentialRejected],
    [
      402,
      DEEPSEEK_FAILURE_MESSAGES.insufficientBalance,
      DEEPSEEK_FAILURE_CODES.insufficientBalance,
    ],
    [429, DEEPSEEK_FAILURE_MESSAGES.rateLimited, DEEPSEEK_FAILURE_CODES.rateLimited],
    [500, DEEPSEEK_FAILURE_MESSAGES.unavailable, DEEPSEEK_FAILURE_CODES.unavailable],
    [503, DEEPSEEK_FAILURE_MESSAGES.unavailable, DEEPSEEK_FAILURE_CODES.unavailable],
    [599, DEEPSEEK_FAILURE_MESSAGES.unavailable, DEEPSEEK_FAILURE_CODES.unavailable],
    [400, DEEPSEEK_FAILURE_MESSAGES.unexpectedStatus(400), DEEPSEEK_FAILURE_CODES.unexpectedStatus],
    [404, DEEPSEEK_FAILURE_MESSAGES.unexpectedStatus(404), DEEPSEEK_FAILURE_CODES.unexpectedStatus],
    [408, DEEPSEEK_FAILURE_MESSAGES.unexpectedStatus(408), DEEPSEEK_FAILURE_CODES.unexpectedStatus],
    [201, DEEPSEEK_FAILURE_MESSAGES.unexpectedStatus(201), DEEPSEEK_FAILURE_CODES.unexpectedStatus],
    [999, DEEPSEEK_FAILURE_MESSAGES.unexpectedResponse, DEEPSEEK_FAILURE_CODES.unexpectedResponse],
  ])("maps HTTP %i to the safe failure message and code", async (status, message, code) => {
    const transport = createRecordingTransport(async () =>
      jsonResponse({ raw: rawMarker, key: apiKey }, status),
    )

    const error = await captureError(() =>
      fetchDeepSeekBalance({
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.message).toBe(message)
    expect(error.code).toBe(code)
    expect(error.cause).toBeUndefined()
    expect(`${error.message} ${String(error.cause)}`).not.toContain(apiKey)
    expect(`${error.message} ${String(error.cause)}`).not.toContain(rawMarker)
  })

  it("maps network rejection to the unavailable message without raw error text", async () => {
    const transport = createRecordingTransport(async () => {
      throw new TypeError(`request failed with ${apiKey} ${rawMarker}`)
    })

    const error = await captureError(() =>
      fetchDeepSeekBalance({
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.message).toBe(DEEPSEEK_FAILURE_MESSAGES.unavailable)
    expect(error.code).toBe(DEEPSEEK_FAILURE_CODES.unavailable)
    expect(error.cause).toBeUndefined()
    expect(error.message).not.toContain(apiKey)
    expect(error.message).not.toContain(rawMarker)
  })

  it("maps invalid JSON on HTTP 200 to the not-valid-JSON message", async () => {
    const transport = createRecordingTransport(async () =>
      invalidJsonResponse(200, new SyntaxError(`bad body ${rawMarker}`)),
    )

    const error = await captureError(() =>
      fetchDeepSeekBalance({
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.message).toBe(DEEPSEEK_FAILURE_MESSAGES.invalidJson)
    expect(error.code).toBe(DEEPSEEK_FAILURE_CODES.invalidJson)
    expect(error.cause).toBeUndefined()
    expect(error.message).not.toContain(rawMarker)
  })

  it("maps malformed balance data to the unexpected-response message", async () => {
    const transport = createRecordingTransport(async () =>
      jsonResponse({ is_available: true, balance_infos: [] }),
    )

    const error = await captureError(() =>
      fetchDeepSeekBalance({
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.message).toBe(DEEPSEEK_FAILURE_MESSAGES.unexpectedResponse)
    expect(error.code).toBe(DEEPSEEK_FAILURE_CODES.unexpectedResponse)
  })

  it("rejects an already-aborted request without calling the transport", async () => {
    const transport = createRecordingTransport(async () => jsonResponse(balanceResponse()))
    const controller = new AbortController()
    controller.abort()

    await expect(
      fetchDeepSeekBalance({ apiKey, signal: controller.signal, fetch: transport.fetch }),
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(transport.calls).toHaveLength(0)
  })

  it("propagates cancellation from the transport as an abort error", async () => {
    const controller = new AbortController()
    const transport = createRecordingTransport(async (request) => {
      controller.abort()
      expect(request.signal).toBe(controller.signal)
      throw createAbortError()
    })

    await expect(
      fetchDeepSeekBalance({ apiKey, signal: controller.signal, fetch: transport.fetch }),
    ).rejects.toMatchObject({ name: "AbortError" })
  })

  it("does not log transport or provider data", async () => {
    const spies = [
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
    ]
    const transport = createRecordingTransport(async () => {
      throw new Error(`${apiKey} ${rawMarker}`)
    })

    await captureError(() =>
      fetchDeepSeekBalance({
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  })
})
