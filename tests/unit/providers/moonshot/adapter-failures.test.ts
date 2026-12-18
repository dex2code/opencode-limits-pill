import { afterEach, describe, expect, it, vi } from "vitest"
import { ProviderAdapterError } from "../../../../src/core/index.ts"
import {
  MOONSHOT_FAILURE_CODE_SUFFIXES,
  MOONSHOT_FAILURE_MESSAGES,
  type MoonshotFailureKind,
} from "../../../../src/providers/moonshot/constants.ts"
import {
  createMoonshotBalanceAdapter,
  MOONSHOT_AI_CN,
  MOONSHOT_AI_GLOBAL,
  MOONSHOT_BALANCE_TIMEOUT_MS,
} from "../../../../src/providers/moonshot/index.ts"
import type { MoonshotPlatform } from "../../../../src/providers/moonshot/ports.ts"
import {
  balanceResponse,
  createAbortError,
  createMoonshotTestDependencies,
  hangingResponse,
  jsonResponse,
  moonshotPlatforms,
} from "../../../helpers/moonshot.ts"

const secret = "sk-moonshot-failure-secret"
const rawMarker = "RAW_FAILURE_BODY"

async function captureAdapterError(action: () => Promise<unknown>): Promise<ProviderAdapterError> {
  try {
    await action()
  } catch (error) {
    if (error instanceof ProviderAdapterError) return error
    throw error
  }
  throw new Error("Expected the retrieval to fail.")
}

type SingleMessageFailureKind = Exclude<
  MoonshotFailureKind,
  "providerErrorCode" | "unexpectedStatus"
>

function expectFailure(
  platform: MoonshotPlatform,
  kind: SingleMessageFailureKind,
): { readonly message: string; readonly code: string } {
  return {
    message: MOONSHOT_FAILURE_MESSAGES[kind](platform.displayName),
    code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES[kind]}`,
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe("MoonshotBalanceAdapter failures and security", () => {
  it("reports the platform's missing-key message when no active credential is available", async () => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform, { apiKey: undefined })
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)
      const expected = expectFailure(platform, "credentialMissing")

      const error = await captureAdapterError(() =>
        adapter.fetchStatus({ signal: new AbortController().signal }),
      )

      expect(error.message).toBe(expected.message)
      expect(error.code).toBe(expected.code)
      expect(error.cause).toBeUndefined()
      expect(dependencies.transport.calls).toHaveLength(0)
    }
  })

  it("treats a blank credential or credential lookup failure as missing", async () => {
    for (const platform of moonshotPlatforms) {
      const expected = expectFailure(platform, "credentialMissing")

      const blank = createMoonshotBalanceAdapter(platform, {
        platform,
        credentials: {
          async resolveApiKey() {
            return "   "
          },
        },
        fetch: createMoonshotTestDependencies(platform).fetch,
      })
      const blankError = await captureAdapterError(() =>
        blank.fetchStatus({ signal: new AbortController().signal }),
      )
      expect(blankError.message).toBe(expected.message)

      const failing = createMoonshotBalanceAdapter(platform, {
        platform,
        credentials: {
          async resolveApiKey() {
            throw new Error(`credential lookup failed ${secret} ${rawMarker}`)
          },
        },
        fetch: createMoonshotTestDependencies(platform).fetch,
      })
      const failingError = await captureAdapterError(() =>
        failing.fetchStatus({ signal: new AbortController().signal }),
      )
      expect(failingError.message).toBe(expected.message)
      expect(failingError.cause).toBeUndefined()
      expect(failingError.message).not.toContain(secret)
      expect(failingError.message).not.toContain(rawMarker)
    }
  })

  it.each([
    [401, "credentialRejected"],
    [403, "credentialRejected"],
    [429, "rateLimited"],
    [500, "unavailable"],
    [503, "unavailable"],
    [400, "unexpectedStatus"],
    [404, "unexpectedStatus"],
    [201, "unexpectedStatus"],
  ] as const)("maps HTTP %i to the safe failure contract", async (status, kind) => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform, {
        handler: async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, status),
      })
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)
      const expected =
        kind === "unexpectedStatus"
          ? {
              message: MOONSHOT_FAILURE_MESSAGES.unexpectedStatus(platform.displayName, status),
              code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES.unexpectedStatus}`,
            }
          : expectFailure(platform, kind)

      const error = await captureAdapterError(() =>
        adapter.fetchStatus({ signal: new AbortController().signal }),
      )

      expect(error.message).toBe(expected.message)
      expect(error.code).toBe(expected.code)
      expect(error.cause).toBeUndefined()
      expect(`${error.message} ${String(error.cause)}`).not.toContain(secret)
      expect(`${error.message} ${String(error.cause)}`).not.toContain(rawMarker)
    }
  })

  it.each([99, 600, 999])(
    "falls back to the frozen text for the out-of-range HTTP status %i",
    async (status) => {
      for (const platform of moonshotPlatforms) {
        const dependencies = createMoonshotTestDependencies(platform, {
          handler: async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, status),
        })
        const adapter = createMoonshotBalanceAdapter(platform, dependencies)
        const expected = expectFailure(platform, "unexpectedResponse")

        const error = await captureAdapterError(() =>
          adapter.fetchStatus({ signal: new AbortController().signal }),
        )

        expect(error.message).toBe(expected.message)
        expect(error.code).toBe(expected.code)
        expect(error.cause).toBeUndefined()
      }
    },
  )

  it("maps a non-zero envelope code to the platform's code-bearing failure", async () => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform, {
        handler: async () => jsonResponse(balanceResponse({}, { code: 7 })),
      })
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)

      const error = await captureAdapterError(() =>
        adapter.fetchStatus({ signal: new AbortController().signal }),
      )

      expect(error.message).toBe(
        MOONSHOT_FAILURE_MESSAGES.providerErrorCode(platform.displayName, 7),
      )
      expect(error.code).toBe(`${platform.providerID}.provider_error_code`)
      expect(error.cause).toBeUndefined()
      expect(error.message).not.toContain(secret)
    }
  })

  it("maps malformed responses, JSON parse failures, and network failures safely", async () => {
    for (const platform of moonshotPlatforms) {
      const expected = expectFailure(platform, "unexpectedResponse")

      const malformed = createMoonshotBalanceAdapter(
        platform,
        createMoonshotTestDependencies(platform, {
          handler: async () => jsonResponse({ code: 0, data: {} }),
        }),
      )
      const malformedError = await captureAdapterError(() =>
        malformed.fetchStatus({ signal: new AbortController().signal }),
      )
      expect(malformedError.message).toBe(expected.message)

      const invalidJson = createMoonshotBalanceAdapter(
        platform,
        createMoonshotTestDependencies(platform, {
          handler: async () => ({
            status: 200,
            async json(): Promise<unknown> {
              throw new SyntaxError(`${rawMarker} ${secret}`)
            },
          }),
        }),
      )
      const jsonError = await captureAdapterError(() =>
        invalidJson.fetchStatus({ signal: new AbortController().signal }),
      )
      const invalidJsonExpected = expectFailure(platform, "invalidJson")
      expect(jsonError.message).toBe(invalidJsonExpected.message)
      expect(jsonError.code).toBe(invalidJsonExpected.code)
      expect(jsonError.cause).toBeUndefined()
      expect(jsonError.message).not.toContain(secret)
      expect(jsonError.message).not.toContain(rawMarker)

      const unavailable = expectFailure(platform, "unavailable")
      const network = createMoonshotBalanceAdapter(
        platform,
        createMoonshotTestDependencies(platform, {
          handler: async () => {
            throw new TypeError(`network failed ${rawMarker} ${secret}`)
          },
        }),
      )
      const networkError = await captureAdapterError(() =>
        network.fetchStatus({ signal: new AbortController().signal }),
      )
      expect(networkError.message).toBe(unavailable.message)
      expect(networkError.code).toBe(unavailable.code)
      expect(networkError.cause).toBeUndefined()
    }
  })

  it("times out a hanging transport at 10 seconds even when it ignores abort", async () => {
    vi.useFakeTimers()
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform, {
        handler: async () => hangingResponse(),
      })
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)
      const expected = expectFailure(platform, "unavailable")

      const request = adapter.fetchStatus({ signal: new AbortController().signal })
      const settled = captureAdapterError(() => request)
      await vi.advanceTimersByTimeAsync(MOONSHOT_BALANCE_TIMEOUT_MS - 1)
      let settledEarly = false
      void settled.then(() => {
        settledEarly = true
      })
      await Promise.resolve()
      expect(settledEarly).toBe(false)

      await vi.advanceTimersByTimeAsync(1)
      const error = await settled
      expect(error.message).toBe(expected.message)
      expect(error.code).toBe(expected.code)
      expect(dependencies.transport.calls).toHaveLength(1)
      expect(dependencies.transport.calls[0]?.signal.aborted).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
    }
  })

  it("bounds a hanging credential lookup by the same timeout", async () => {
    vi.useFakeTimers()
    for (const platform of moonshotPlatforms) {
      const adapter = createMoonshotBalanceAdapter(platform, {
        platform,
        credentials: {
          resolveApiKey: async () => new Promise<string | undefined>(() => undefined),
        },
        fetch: createMoonshotTestDependencies(platform).fetch,
      })
      const expected = expectFailure(platform, "unavailable")

      const request = adapter.fetchStatus({ signal: new AbortController().signal })
      const settled = captureAdapterError(() => request)
      await vi.advanceTimersByTimeAsync(MOONSHOT_BALANCE_TIMEOUT_MS)
      const error = await settled

      expect(error.message).toBe(expected.message)
      expect(error.code).toBe(expected.code)
      expect(vi.getTimerCount()).toBe(0)
    }
  })

  it("clears request timers and listeners after success and expected failure", async () => {
    vi.useFakeTimers()
    const success = createMoonshotBalanceAdapter(
      MOONSHOT_AI_GLOBAL,
      createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL),
    )
    await expect(
      success.fetchStatus({ signal: new AbortController().signal }),
    ).resolves.toMatchObject({ pillText: "$49.59" })
    expect(vi.getTimerCount()).toBe(0)

    const failure = createMoonshotBalanceAdapter(
      MOONSHOT_AI_GLOBAL,
      createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL, { apiKey: undefined }),
    )
    await captureAdapterError(() => failure.fetchStatus({ signal: new AbortController().signal }))
    expect(vi.getTimerCount()).toBe(0)
  })

  it("rejects caller abort before and during retrieval as AbortError, not a user failure", async () => {
    for (const platform of moonshotPlatforms) {
      const before = createMoonshotBalanceAdapter(
        platform,
        createMoonshotTestDependencies(platform),
      )
      const beforeController = new AbortController()
      beforeController.abort()
      await expect(before.fetchStatus({ signal: beforeController.signal })).rejects.toMatchObject({
        name: "AbortError",
      })

      const during = createMoonshotBalanceAdapter(
        platform,
        createMoonshotTestDependencies(platform, {
          handler: async (request) =>
            new Promise((_resolve, reject) => {
              request.signal.addEventListener("abort", () => reject(createAbortError()), {
                once: true,
              })
            }),
        }),
      )
      const controller = new AbortController()
      const request = during.fetchStatus({ signal: controller.signal })
      await Promise.resolve()
      await Promise.resolve()
      controller.abort()

      await expect(request).rejects.toMatchObject({ name: "AbortError" })
    }
  })

  it("rejects caller abort while a credential lookup hangs, even if it ignores abort", async () => {
    for (const platform of moonshotPlatforms) {
      const adapter = createMoonshotBalanceAdapter(platform, {
        platform,
        credentials: {
          resolveApiKey: async () => new Promise<string | undefined>(() => undefined),
        },
        fetch: createMoonshotTestDependencies(platform).fetch,
      })
      const controller = new AbortController()
      const request = adapter.fetchStatus({ signal: controller.signal })
      controller.abort()

      await expect(request).rejects.toMatchObject({ name: "AbortError" })
    }
  })

  it("uses the active credential on every call, observes changes and removal, never retries", async () => {
    const dependencies = createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL, {
      apiKey: "first-key",
    })
    const adapter = createMoonshotBalanceAdapter(MOONSHOT_AI_GLOBAL, dependencies)
    const signal = new AbortController().signal

    await adapter.fetchStatus({ signal })
    dependencies.credentials.apiKey = "second-key"
    await adapter.fetchStatus({ signal })
    expect(dependencies.transport.calls[0]?.headers.Authorization).toBe("Bearer first-key")
    expect(dependencies.transport.calls[1]?.headers.Authorization).toBe("Bearer second-key")
    expect(dependencies.transport.calls[1]?.url).toBe(MOONSHOT_AI_GLOBAL.balanceUrl)

    dependencies.credentials.apiKey = undefined
    const error = await captureAdapterError(() => adapter.fetchStatus({ signal }))
    expect(error.message).toBe(
      MOONSHOT_FAILURE_MESSAGES.credentialMissing(MOONSHOT_AI_GLOBAL.displayName),
    )
    expect(dependencies.transport.calls).toHaveLength(2)

    const failing = createMoonshotBalanceAdapter(
      MOONSHOT_AI_GLOBAL,
      createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL, {
        handler: async () => jsonResponse({}, 500),
      }),
    )
    await captureAdapterError(() => failing.fetchStatus({ signal: new AbortController().signal }))
    expect(failing.providerID).toBe(MOONSHOT_AI_GLOBAL.providerID)
  })

  it("never leaks the key, header, raw body, or raw errors to output or console", async () => {
    const spies = [
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
    ]
    for (const platform of moonshotPlatforms) {
      const adapter = createMoonshotBalanceAdapter(
        platform,
        createMoonshotTestDependencies(platform, {
          handler: async () => {
            throw new Error(`Authorization: Bearer ${secret} ${rawMarker}`)
          },
        }),
      )

      const error = await captureAdapterError(() =>
        adapter.fetchStatus({ signal: new AbortController().signal }),
      )
      const serialized = `${error.name} ${error.message} ${error.code ?? ""} ${String(error.cause)}`
      expect(serialized).not.toContain(secret)
      expect(serialized).not.toContain("Authorization")
      expect(serialized).not.toContain(rawMarker)
    }
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  })

  it("performs no requests for the other platform: instances share no transport or key", async () => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform)
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)
      await adapter.fetchStatus({ signal: new AbortController().signal })

      expect(dependencies.transport.calls).toHaveLength(1)
      expect(dependencies.transport.calls[0]?.url).toBe(platform.balanceUrl)
      const other = platform === MOONSHOT_AI_GLOBAL ? MOONSHOT_AI_CN : MOONSHOT_AI_GLOBAL
      expect(dependencies.transport.calls[0]?.url).not.toBe(other.balanceUrl)
    }
  })
})
