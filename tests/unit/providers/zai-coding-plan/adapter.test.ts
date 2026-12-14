import { describe, expect, it } from "vitest"
import { validateProviderStatusPayload } from "../../../../src/core/index.ts"
import { createZaiCodingPlanAdapter } from "../../../../src/providers/zai-coding-plan/index.ts"
import {
  createFakeClock,
  createFakeCredentialSource,
  createRecordingTransport,
  fiveHourEntry,
  jsonResponse,
  liveQuotaResponse,
  quotaEnvelope,
  TEST_NOW_MS,
  weeklyEntry,
} from "../../../helpers/zai-coding-plan.ts"

function makeAdapter(
  options: { apiKey?: string | undefined; body?: unknown; nowMs?: number } = {},
) {
  const credentials = createFakeCredentialSource(options.apiKey ?? "sk-adapter-secret")
  const clock = createFakeClock(options.nowMs)
  const transport = createRecordingTransport(async () =>
    jsonResponse(options.body ?? liveQuotaResponse()),
  )
  const adapter = createZaiCodingPlanAdapter({ credentials, clock, fetch: transport.fetch })
  return { credentials, clock, transport, adapter }
}

describe("ZaiCodingPlanUsageAdapter", () => {
  it("shows the reported 5-hour percentage in the pill", async () => {
    const { adapter } = makeAdapter()
    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(payload.pillText).toBe("5h usage: 4%")
  })

  it("never lets the weekly window into the pill, even when exhausted", async () => {
    const { adapter } = makeAdapter({
      body: quotaEnvelope({
        limits: [
          fiveHourEntry(),
          weeklyEntry({ percentage: 100, currentValue: 10000, remaining: 0 }),
        ],
      }),
    })
    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(payload.pillText).toBe("5h usage: 4%")
  })

  it("returns the tier-derived modal title and the exact modal breakdown", async () => {
    const { adapter } = makeAdapter()
    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(payload.detailTitle).toBe("GLM Coding Plan Lite")
    expect(payload.detailText).toContain("5-hour window")
    expect(payload.detailText).toContain("Used: 98 / 2,000 credits (4%)")
    expect(payload.detailText).toContain("Weekly window")
  })

  it("falls back to the generic title for an unknown tier", async () => {
    const { adapter } = makeAdapter({ body: quotaEnvelope({ level: "turbo" }) })
    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(payload.detailTitle).toBe("GLM Coding Plan")
  })

  it("produces a payload the foundation validator accepts", async () => {
    const { adapter } = makeAdapter()
    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(validateProviderStatusPayload(payload)).toEqual(payload)
  })

  it("reads the active credential on every retrieval without caching", async () => {
    const { credentials, transport, adapter } = makeAdapter({ apiKey: "first-key" })
    const signal = new AbortController().signal

    await adapter.fetchStatus({ signal })
    credentials.apiKey = "second-key"
    await adapter.fetchStatus({ signal })

    expect(credentials.calls).toHaveLength(2)
    expect(transport.calls).toHaveLength(2)
    expect(transport.calls[0]?.headers.Authorization).toBe("first-key")
    expect(transport.calls[1]?.headers.Authorization).toBe("second-key")
  })

  it("reads the clock once per retrieval", async () => {
    let reads = 0
    const adapter = createZaiCodingPlanAdapter({
      credentials: createFakeCredentialSource(),
      clock: () => {
        reads += 1
        return TEST_NOW_MS
      },
      fetch: createRecordingTransport(async () => jsonResponse(liveQuotaResponse())).fetch,
    })

    await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(reads).toBe(1)
  })

  it("rejects an already-aborted caller before resolving a credential", async () => {
    const { credentials, adapter } = makeAdapter()
    const controller = new AbortController()
    controller.abort()

    await expect(adapter.fetchStatus({ signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    })
    expect(credentials.calls).toHaveLength(0)
  })

  it("is deterministic for identical inputs and doubles", async () => {
    const make = () => makeAdapter()
    const signal = new AbortController().signal

    const first = await make().adapter.fetchStatus({ signal })
    const second = await make().adapter.fetchStatus({ signal })
    expect(first).toEqual(second)
  })

  it("keeps the weekly percentage out of the pill for the weekly-only percentage signal", async () => {
    const { adapter } = makeAdapter({
      body: quotaEnvelope({ limits: [fiveHourEntry({ percentage: 17 }), weeklyEntry()] }),
    })
    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(payload.pillText).toBe("5h usage: 17%")
  })
})
