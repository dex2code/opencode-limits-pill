import { describe, expect, it, vi } from "vitest"
import { ProviderAdapterError } from "../../../../src/core/index.ts"
import { fetchMoonshotBalance } from "../../../../src/providers/moonshot/client.ts"
import {
  MOONSHOT_ACCEPT_HEADER,
  MOONSHOT_ACCEPT_VALUE,
  MOONSHOT_AUTHORIZATION_HEADER,
  MOONSHOT_BALANCE_METHOD,
  MOONSHOT_FAILURE_CODE_SUFFIXES,
  MOONSHOT_FAILURE_MESSAGES,
} from "../../../../src/providers/moonshot/constants.ts"
import {
  MOONSHOT_AI_CN,
  MOONSHOT_AI_GLOBAL,
  type MoonshotPlatform,
} from "../../../../src/providers/moonshot/index.ts"
import {
  balanceResponse,
  createAbortError,
  createRecordingTransport,
  invalidJsonResponse,
  jsonResponse,
  moonshotPlatforms,
} from "../../../helpers/moonshot.ts"

const apiKey = "sk-moonshot-secret"
const rawMarker = "RAW_RESPONSE_MARKER"
const globalPlatform = MOONSHOT_AI_GLOBAL
const chinaPlatform = MOONSHOT_AI_CN

type FailureKind = keyof typeof MOONSHOT_FAILURE_CODE_SUFFIXES

function expectedCode(platform: MoonshotPlatform, kind: FailureKind): string {
  return `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES[kind]}`
}

async function captureError(action: () => Promise<unknown>): Promise<ProviderAdapterError> {
  try {
    await action()
  } catch (error) {
    if (error instanceof ProviderAdapterError) return error
    throw error
  }
  throw new Error("Expected the retrieval to fail.")
}

describe("fetchMoonshotBalance", () => {
  it("issues the platform's fixed GET with the bearer key and accept header", async () => {
    for (const platform of moonshotPlatforms) {
      const transport = createRecordingTransport(async () => jsonResponse(balanceResponse()))
      const signal = new AbortController().signal

      const balance = await fetchMoonshotBalance({
        platform,
        apiKey,
        signal,
        fetch: transport.fetch,
      })

      expect(balance.availableBalance).toBe(49.58894)
      expect(transport.calls).toHaveLength(1)
      const call = transport.calls[0]
      expect(call?.url).toBe(platform.balanceUrl)
      expect(call?.method).toBe(MOONSHOT_BALANCE_METHOD)
      expect(call?.headers[MOONSHOT_AUTHORIZATION_HEADER]).toBe(`Bearer ${apiKey}`)
      expect(call?.headers[MOONSHOT_ACCEPT_HEADER]).toBe(MOONSHOT_ACCEPT_VALUE)
      expect(call?.signal).toBe(signal)
    }
  })

  it.each([401, 403])(
    "maps HTTP %i to the platform's credential-rejected failure",
    async (status) => {
      for (const platform of moonshotPlatforms) {
        const transport = createRecordingTransport(async () =>
          jsonResponse({ raw: rawMarker, key: apiKey }, status),
        )

        const error = await captureError(() =>
          fetchMoonshotBalance({
            platform,
            apiKey,
            signal: new AbortController().signal,
            fetch: transport.fetch,
          }),
        )

        expect(error.message).toBe(
          MOONSHOT_FAILURE_MESSAGES.credentialRejected(platform.displayName),
        )
        expect(error.code).toBe(expectedCode(platform, "credentialRejected"))
        expect(error.cause).toBeUndefined()
        expect(`${error.message} ${String(error.cause)}`).not.toContain(apiKey)
        expect(`${error.message} ${String(error.cause)}`).not.toContain(rawMarker)
      }
    },
  )

  it("maps HTTP 429 to the rate-limited failure", async () => {
    const transport = createRecordingTransport(async () => jsonResponse({}, 429))

    const error = await captureError(() =>
      fetchMoonshotBalance({
        platform: globalPlatform,
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.code).toBe(expectedCode(globalPlatform, "rateLimited"))
    expect(error.message).toBe(MOONSHOT_FAILURE_MESSAGES.rateLimited(globalPlatform.displayName))
  })

  it.each([500, 503, 599])("maps HTTP %i to the unavailable failure", async (status) => {
    const transport = createRecordingTransport(async () => jsonResponse({ raw: rawMarker }, status))

    const error = await captureError(() =>
      fetchMoonshotBalance({
        platform: globalPlatform,
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.code).toBe(expectedCode(globalPlatform, "unavailable"))
    expect(error.cause).toBeUndefined()
    expect(error.message).not.toContain(rawMarker)
  })

  it.each([201, 400, 404, 408])(
    "maps other non-200 HTTP %i to the unexpected-status failure",
    async (status) => {
      const transport = createRecordingTransport(async () =>
        jsonResponse({ raw: rawMarker }, status),
      )

      const error = await captureError(() =>
        fetchMoonshotBalance({
          platform: globalPlatform,
          apiKey,
          signal: new AbortController().signal,
          fetch: transport.fetch,
        }),
      )

      expect(error.message).toBe(
        MOONSHOT_FAILURE_MESSAGES.unexpectedStatus(globalPlatform.displayName, status),
      )
      expect(error.code).toBe(expectedCode(globalPlatform, "unexpectedStatus"))
      expect(error.cause).toBeUndefined()
      expect(error.message).not.toContain(rawMarker)
    },
  )

  it.each([99, 600, 999])(
    "falls back to the frozen text for the out-of-range HTTP status %i",
    async (status) => {
      const transport = createRecordingTransport(async () =>
        jsonResponse({ raw: rawMarker }, status),
      )

      const error = await captureError(() =>
        fetchMoonshotBalance({
          platform: globalPlatform,
          apiKey,
          signal: new AbortController().signal,
          fetch: transport.fetch,
        }),
      )

      expect(error.message).toBe(
        MOONSHOT_FAILURE_MESSAGES.unexpectedResponse(globalPlatform.displayName),
      )
      expect(error.code).toBe(expectedCode(globalPlatform, "unexpectedResponse"))
      expect(error.cause).toBeUndefined()
    },
  )

  it("maps network rejection to the unavailable failure without raw error text", async () => {
    const transport = createRecordingTransport(async () => {
      throw new TypeError(`request failed with ${apiKey} ${rawMarker}`)
    })

    const error = await captureError(() =>
      fetchMoonshotBalance({
        platform: globalPlatform,
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.code).toBe(expectedCode(globalPlatform, "unavailable"))
    expect(error.cause).toBeUndefined()
    expect(error.message).not.toContain(apiKey)
    expect(error.message).not.toContain(rawMarker)
  })

  it("maps invalid JSON on HTTP 200 to the not-valid-JSON failure", async () => {
    const transport = createRecordingTransport(async () =>
      invalidJsonResponse(200, new SyntaxError(`bad body ${rawMarker}`)),
    )

    const error = await captureError(() =>
      fetchMoonshotBalance({
        platform: globalPlatform,
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.message).toBe(MOONSHOT_FAILURE_MESSAGES.invalidJson(globalPlatform.displayName))
    expect(error.code).toBe(expectedCode(globalPlatform, "invalidJson"))
    expect(error.cause).toBeUndefined()
    expect(error.message).not.toContain(rawMarker)
  })

  it("maps a malformed 200 body to the unexpected-response failure", async () => {
    const transport = createRecordingTransport(async () =>
      jsonResponse({ code: 0, data: { available_balance: "49.58894" } }),
    )

    const error = await captureError(() =>
      fetchMoonshotBalance({
        platform: globalPlatform,
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.code).toBe(expectedCode(globalPlatform, "unexpectedResponse"))
  })

  it("maps a non-zero envelope code to the platform's code-bearing failure", async () => {
    for (const platform of moonshotPlatforms) {
      const transport = createRecordingTransport(async () =>
        jsonResponse(balanceResponse({}, { code: 7 })),
      )

      const error = await captureError(() =>
        fetchMoonshotBalance({
          platform,
          apiKey,
          signal: new AbortController().signal,
          fetch: transport.fetch,
        }),
      )

      expect(error.message).toBe(
        MOONSHOT_FAILURE_MESSAGES.providerErrorCode(platform.displayName, 7),
      )
      expect(error.code).toBe(expectedCode(platform, "providerErrorCode"))
      expect(error.cause).toBeUndefined()
    }
  })

  it.each(["2", 0.5, -1, 1_000_000])(
    "falls back to the frozen text for a non-validated envelope code %p",
    async (code) => {
      const transport = createRecordingTransport(async () =>
        jsonResponse(balanceResponse({}, { code })),
      )

      const error = await captureError(() =>
        fetchMoonshotBalance({
          platform: globalPlatform,
          apiKey,
          signal: new AbortController().signal,
          fetch: transport.fetch,
        }),
      )

      expect(error.message).toBe(
        MOONSHOT_FAILURE_MESSAGES.unexpectedResponse(globalPlatform.displayName),
      )
      expect(error.code).toBe(expectedCode(globalPlatform, "unexpectedResponse"))
      expect(error.cause).toBeUndefined()
    },
  )

  it("consults no provider settings or custom endpoint: only the fixed platform URL", async () => {
    const transport = createRecordingTransport(async () => jsonResponse(balanceResponse()))

    await fetchMoonshotBalance({
      platform: chinaPlatform,
      apiKey,
      signal: new AbortController().signal,
      fetch: transport.fetch,
    })

    expect(transport.calls).toHaveLength(1)
    expect(transport.calls[0]?.url).toBe(chinaPlatform.balanceUrl)
  })

  it("rejects an already-aborted request without calling the transport", async () => {
    const transport = createRecordingTransport(async () => jsonResponse(balanceResponse()))
    const controller = new AbortController()
    controller.abort()

    await expect(
      fetchMoonshotBalance({
        platform: globalPlatform,
        apiKey,
        signal: controller.signal,
        fetch: transport.fetch,
      }),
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
      fetchMoonshotBalance({
        platform: globalPlatform,
        apiKey,
        signal: controller.signal,
        fetch: transport.fetch,
      }),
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
      fetchMoonshotBalance({
        platform: globalPlatform,
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  })
})
