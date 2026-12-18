import { describe, expect, it } from "vitest"
import { ProviderAdapterError } from "../../../../src/core/index.ts"
import { fetchZaiCodingPlanUsage } from "../../../../src/providers/zai-coding-plan/client.ts"
import {
  ZAI_FAILURE_CODES,
  ZAI_FAILURE_MESSAGES,
} from "../../../../src/providers/zai-coding-plan/constants.ts"
import {
  createRecordingTransport,
  invalidJsonResponse,
  jsonResponse,
  liveQuotaResponse,
  quotaFailureEnvelope,
} from "../../../helpers/zai-coding-plan.ts"

const apiKey = "sk-zai-client-secret"
const chineseMsg = "身份验证失败。"

async function captureError(action: () => Promise<unknown>): Promise<ProviderAdapterError> {
  try {
    await action()
  } catch (error) {
    if (error instanceof ProviderAdapterError) return error
    throw error
  }
  throw new Error("Expected the retrieval to fail.")
}

describe("fetchZaiCodingPlanUsage request shape", () => {
  it("issues the fixed GET with the raw-key authorization and Z.AI headers", async () => {
    const transport = createRecordingTransport(async () => jsonResponse(liveQuotaResponse()))
    await fetchZaiCodingPlanUsage({
      apiKey,
      signal: new AbortController().signal,
      fetch: transport.fetch,
    })

    expect(transport.calls).toHaveLength(1)
    const request = transport.calls[0]
    expect(request?.url).toBe("https://api.z.ai/api/monitor/usage/quota/limit")
    expect(request?.method).toBe("GET")
    expect(request?.headers.Authorization).toBe(apiKey)
    expect(request?.headers.Authorization).not.toContain("Bearer")
    expect(request?.headers["Accept-Language"]).toBe("en-US,en")
    expect(request?.headers["Content-Type"]).toBe("application/json")
  })

  it("returns the decoded usage snapshot for a valid envelope", async () => {
    const usage = await fetchZaiCodingPlanUsage({
      apiKey,
      signal: new AbortController().signal,
      fetch: createRecordingTransport(async () => jsonResponse(liveQuotaResponse())).fetch,
    })
    expect(usage.tier).toBe("lite")
    expect(usage.fiveHourWindow.usedCredits).toBe(98)
    expect(usage.weeklyWindow?.usedCredits).toBe(1757)
  })
})

describe("fetchZaiCodingPlanUsage HTTP status classification", () => {
  const cases: readonly [number, string][] = [
    [401, ZAI_FAILURE_MESSAGES.credentialRejected],
    [403, ZAI_FAILURE_MESSAGES.credentialRejected],
    [429, ZAI_FAILURE_MESSAGES.rateLimited],
    [500, ZAI_FAILURE_MESSAGES.unavailable],
    [599, ZAI_FAILURE_MESSAGES.unavailable],
    [302, ZAI_FAILURE_MESSAGES.unexpectedStatus(302)],
    [404, ZAI_FAILURE_MESSAGES.unexpectedStatus(404)],
    [418, ZAI_FAILURE_MESSAGES.unexpectedStatus(418)],
  ]

  for (const [status, message] of cases) {
    it(`maps HTTP ${status} to the safe failure`, async () => {
      await expect(
        fetchZaiCodingPlanUsage({
          apiKey,
          signal: new AbortController().signal,
          fetch: createRecordingTransport(async () => jsonResponse({ raw: "body" }, status)).fetch,
        }),
      ).rejects.toThrow(message)
    })
  }

  it.each([99, 600, 999])(
    "falls back to the frozen text for the out-of-range HTTP status %i",
    async (status) => {
      const transport = createRecordingTransport(async () => jsonResponse({ raw: "body" }, status))
      const error = await captureError(() =>
        fetchZaiCodingPlanUsage({
          apiKey,
          signal: new AbortController().signal,
          fetch: transport.fetch,
        }),
      )

      expect(error.message).toBe(ZAI_FAILURE_MESSAGES.unexpectedResponse)
      expect(error.code).toBe(ZAI_FAILURE_CODES.unexpectedResponse)
      expect(error.cause).toBeUndefined()
    },
  )
})

describe("fetchZaiCodingPlanUsage envelope classification inside HTTP 200", () => {
  const cases: readonly [unknown, string][] = [
    [quotaFailureEnvelope(1000), ZAI_FAILURE_MESSAGES.credentialRejected],
    [quotaFailureEnvelope(1113), ZAI_FAILURE_MESSAGES.noPlan],
    [quotaFailureEnvelope(999), ZAI_FAILURE_MESSAGES.providerErrorCode(999)],
    [{ success: true, code: 500 }, ZAI_FAILURE_MESSAGES.providerErrorCode(500)],
    [{ success: false, code: "1000" }, ZAI_FAILURE_MESSAGES.unexpectedResponse],
    [{ success: true, code: "200" }, ZAI_FAILURE_MESSAGES.unexpectedResponse],
    [{ success: true, code: 1.5 }, ZAI_FAILURE_MESSAGES.unexpectedResponse],
    [{ success: true, data: { limits: [] } }, ZAI_FAILURE_MESSAGES.unexpectedResponse],
    [{ raw: "not an envelope" }, ZAI_FAILURE_MESSAGES.unexpectedResponse],
  ]

  for (const [body, message] of cases) {
    it(`maps an HTTP 200 envelope failure to the safe failure`, async () => {
      await expect(
        fetchZaiCodingPlanUsage({
          apiKey,
          signal: new AbortController().signal,
          fetch: createRecordingTransport(async () => jsonResponse(body)).fetch,
        }),
      ).rejects.toThrow(message)
    })
  }

  it("pairs the code-bearing failure with its stable code and exact interpolated message", async () => {
    const transport = createRecordingTransport(async () => jsonResponse(quotaFailureEnvelope(1234)))
    const error = await captureError(() =>
      fetchZaiCodingPlanUsage({
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.message).toBe(ZAI_FAILURE_MESSAGES.providerErrorCode(1234))
    expect(error.code).toBe(ZAI_FAILURE_CODES.providerErrorCode)
    expect(error.cause).toBeUndefined()
  })

  it("maps an unparseable 200 body to the not-valid-JSON failure", async () => {
    const transport = createRecordingTransport(async () => invalidJsonResponse())
    const error = await captureError(() =>
      fetchZaiCodingPlanUsage({
        apiKey,
        signal: new AbortController().signal,
        fetch: transport.fetch,
      }),
    )

    expect(error.message).toBe(ZAI_FAILURE_MESSAGES.invalidJson)
    expect(error.code).toBe(ZAI_FAILURE_CODES.invalidJson)
    expect(error.cause).toBeUndefined()
  })
})

describe("fetchZaiCodingPlanUsage transport failures and cancellation", () => {
  it("maps transport rejection to the unavailable failure without leaking the error text", async () => {
    await expect(
      fetchZaiCodingPlanUsage({
        apiKey,
        signal: new AbortController().signal,
        fetch: createRecordingTransport(async () => {
          throw new Error(`network down ${apiKey}`)
        }).fetch,
      }),
    ).rejects.toThrow(ZAI_FAILURE_MESSAGES.unavailable)
  })

  it("propagates caller cancellation as an abort error", async () => {
    const controller = new AbortController()
    controller.abort()
    const transport = createRecordingTransport(async () => jsonResponse(liveQuotaResponse()))
    await expect(
      fetchZaiCodingPlanUsage({ apiKey, signal: controller.signal, fetch: transport.fetch }),
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(transport.calls).toHaveLength(0)
  })
})

describe("fetchZaiCodingPlanUsage leak prevention", () => {
  it("never includes the key, authorization header, raw body, or provider msg in thrown errors", async () => {
    const probes = [
      async () =>
        fetchZaiCodingPlanUsage({
          apiKey,
          signal: new AbortController().signal,
          fetch: createRecordingTransport(async () =>
            jsonResponse(quotaFailureEnvelope(1000, chineseMsg)),
          ).fetch,
        }),
      async () =>
        fetchZaiCodingPlanUsage({
          apiKey,
          signal: new AbortController().signal,
          fetch: createRecordingTransport(async () => jsonResponse({ raw: apiKey }, 500)).fetch,
        }),
      async () =>
        fetchZaiCodingPlanUsage({
          apiKey,
          signal: new AbortController().signal,
          fetch: createRecordingTransport(async () => {
            throw new Error(`boom ${apiKey} ${chineseMsg}`)
          }).fetch,
        }),
    ]

    for (const probe of probes) {
      let thrown: unknown
      try {
        await probe()
        throw new Error("expected failure")
      } catch (error) {
        thrown = error
      }
      const text = JSON.stringify(thrown) ?? ""
      expect(text).not.toContain(apiKey)
      expect(text).not.toContain("Authorization")
      expect(text).not.toContain(chineseMsg)
    }
  })
})
