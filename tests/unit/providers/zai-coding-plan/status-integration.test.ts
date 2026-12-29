import { describe, expect, it, vi } from "vitest"
import type { ProviderStatusResult, SubscriptionState } from "../../../../src/core/index.ts"
import { projectPill } from "../../../../src/gui/pill.ts"
import { createProductionAdapters } from "../../../../src/providers/index.ts"
import { MOONSHOT_AI_CN, MOONSHOT_AI_GLOBAL } from "../../../../src/providers/moonshot/index.ts"
import {
  ZAI_FAILURE_CODES,
  ZAI_FAILURE_MESSAGES,
} from "../../../../src/providers/zai-coding-plan/constants.ts"
import { ZAI_CODING_PLAN_PROVIDER_ID } from "../../../../src/providers/zai-coding-plan/index.ts"
import { resolveOpenCodeApiKey } from "../../../../src/server/credentials.ts"
import { createServerPlugin } from "../../../../src/server/plugin.ts"
import { flushMicrotasks } from "../../../helpers/fakes.ts"
import { renderDetailsCompat } from "../../../helpers/gui-fakes"
import {
  createRecordingTransport,
  hangingResponse,
  jsonResponse,
  liveQuotaResponse,
  liveQuotaResponseBeforeFirstUsage,
  quotaFailureEnvelope,
  TEST_NOW_MS,
} from "../../../helpers/zai-coding-plan.ts"

interface Handlers {
  readonly listProviders: (input: unknown, context: unknown) => Promise<unknown>
  readonly fetchStatus: (input: unknown, context: unknown) => Promise<unknown>
}

const secret = "zai-status-integration-secret"
const rawMarker = "RAW_STATUS_BODY"
const chineseMsg = "身份验证失败。"

async function createHarness(initialKey: string | undefined = secret) {
  let apiKey: string | undefined = initialKey
  let handler: Parameters<typeof createRecordingTransport>[0] = async () =>
    jsonResponse(liveQuotaResponse())
  const transport = createRecordingTransport(async (request) => handler(request))
  const registered: Handlers[] = []
  const context = {
    options: {},
    provider: {
      async get() {
        return { data: { integrationID: ZAI_CODING_PLAN_PROVIDER_ID } }
      },
    },
    integration: {
      connection: {
        async active() {
          return { type: "credential", id: "cred-1", label: "Z.AI Coding Plan", method: "key" }
        },
        async resolve() {
          return apiKey === undefined ? undefined : { type: "key", key: apiKey }
        },
      },
    },
    rpc: {
      async register(_definition: unknown, handlers: Handlers) {
        registered.push(handlers)
        return {
          async dispose() {
            return undefined
          },
          events: { async emit() {} },
        }
      },
    },
  } as never

  const plugin = createServerPlugin({
    id: "production-status-test",
    adapters: (_options, ctx) =>
      createProductionAdapters({
        deepseek: {
          credentials: {
            resolveApiKey: () => {
              throw new Error("the deepseek adapter must not be exercised by this harness")
            },
          },
          fetch: () => {
            throw new Error("the deepseek adapter must not be exercised by this harness")
          },
        },
        zaiCodingPlan: {
          credentials: {
            resolveApiKey: (signal) =>
              resolveOpenCodeApiKey(ctx, ZAI_CODING_PLAN_PROVIDER_ID, signal),
          },
          fetch: transport.fetch,
          clock: () => TEST_NOW_MS,
        },
        moonshotAi: {
          platform: MOONSHOT_AI_GLOBAL,
          credentials: {
            resolveApiKey: () => {
              throw new Error("the moonshot adapters must not be exercised by this harness")
            },
          },
          fetch: () => {
            throw new Error("the moonshot adapters must not be exercised by this harness")
          },
        },
        moonshotAiCn: {
          platform: MOONSHOT_AI_CN,
          credentials: {
            resolveApiKey: () => {
              throw new Error("the moonshot adapters must not be exercised by this harness")
            },
          },
          fetch: () => {
            throw new Error("the moonshot adapters must not be exercised by this harness")
          },
        },
      }),
  })
  await plugin.setup(context)
  const handlers = registered[0]
  if (handlers === undefined) throw new Error("handlers missing")
  return {
    handlers,
    transport,
    setKey: (next: string | undefined) => {
      apiKey = next
    },
    setHandler: (next: typeof handler) => {
      handler = next
    },
  }
}

function callContext(signal: AbortSignal = new AbortController().signal) {
  return {
    signal,
    error: () => {
      throw new Error("unexpected handler error")
    },
  }
}

async function fetchResult(
  harness: Awaited<ReturnType<typeof createHarness>>,
  context = callContext(),
): Promise<ProviderStatusResult> {
  return (await harness.handlers.fetchStatus(
    { providerID: ZAI_CODING_PLAN_PROVIDER_ID },
    context,
  )) as ProviderStatusResult
}

describe("Z.AI Coding Plan production status integration", () => {
  it("serves the loaded title and breakdown through the status RPC handler and dialog", async () => {
    const harness = await createHarness()

    await expect(harness.handlers.listProviders({}, callContext())).resolves.toEqual({
      providerIDs: ["deepseek", "zai-coding-plan", "moonshotai", "moonshotai-cn"],
    })

    const loaded = await fetchResult(harness)
    expect(loaded).toMatchObject({
      status: "loaded",
      pillText: "5h usage: 4%",
      detailTitle: "GLM Coding Plan Lite",
    })
    if (loaded.status !== "loaded") throw new Error("expected loaded")
    expect(loaded.detailText).toContain("Used: 98 / 2,000 credits (4%)")

    const pill = projectPill({ kind: "loaded", ...loaded, lastSuccessAt: 1 })
    expect(pill?.label).toBe("5h usage: 4%")
    expect(pill?.openable).toBe(true)

    const state: SubscriptionState = { kind: "loaded", ...loaded, lastSuccessAt: 1 }
    const view = renderDetailsCompat(state, () => "30.12.2026, 12:00")
    expect(view.dialogTitle).toBe("GLM Coding Plan Lite")
    expect(view.container.textContent).not.toContain(secret)
  })

  it("loads the live no-usage-yet response captured before the window's first chat request", async () => {
    const harness = await createHarness()
    harness.setHandler(async () => jsonResponse(liveQuotaResponseBeforeFirstUsage()))
    const result = await fetchResult(harness)
    expect(result).toMatchObject({
      status: "loaded",
      pillText: "5h usage: 0%",
      detailTitle: "GLM Coding Plan Lite",
    })
    if (result.status !== "loaded") throw new Error("expected loaded")
    const fiveHourBlock = result.detailText.split("\n\n")[0] ?? ""
    expect(fiveHourBlock).toBe(["5-hour window", "Used: 0 / 2,000 credits (0%)"].join("\n"))
    expect(result.detailText).toContain("Resets in")
  })

  it("maps every failure mode to the safe RPC result without leaking data", async () => {
    const consoleSpies = [
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
    ]
    const harness = await createHarness()

    harness.setKey(undefined)
    const missing = await fetchResult(harness)
    expect(missing).toEqual({
      status: "failed",
      error: {
        message: ZAI_FAILURE_MESSAGES.credentialMissing,
        code: ZAI_FAILURE_CODES.credentialMissing,
      },
    })

    const scenarios: readonly [() => void, string, string][] = [
      [
        () => harness.setKey(secret),
        ZAI_FAILURE_MESSAGES.credentialRejected,
        ZAI_FAILURE_CODES.credentialRejected,
      ],
      [() => harness.setKey(secret), ZAI_FAILURE_MESSAGES.noPlan, ZAI_FAILURE_CODES.noPlan],
      [
        () => harness.setKey(secret),
        ZAI_FAILURE_MESSAGES.rateLimited,
        ZAI_FAILURE_CODES.rateLimited,
      ],
      [
        () => harness.setKey(secret),
        ZAI_FAILURE_MESSAGES.unavailable,
        ZAI_FAILURE_CODES.unavailable,
      ],
      [
        () => harness.setKey(secret),
        ZAI_FAILURE_MESSAGES.unexpectedResponse,
        ZAI_FAILURE_CODES.unexpectedResponse,
      ],
    ]
    const handlers = [
      async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, 401),
      async () => jsonResponse(quotaFailureEnvelope(1113, chineseMsg)),
      async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, 429),
      async () => {
        throw new Error(`network ${secret} ${rawMarker}`)
      },
      async () => jsonResponse({ raw: `${rawMarker} ${secret}`, success: true }),
    ]
    for (let index = 0; index < scenarios.length; index += 1) {
      const scenario = scenarios[index]
      const handler = handlers[index]
      if (scenario === undefined || handler === undefined) continue
      scenario[0]()
      harness.setHandler(handler)
      const result = await fetchResult(harness)
      expect(result).toEqual({
        status: "failed",
        error: { message: scenario[1], code: scenario[2] },
      })
      const serialized = JSON.stringify(result)
      expect(serialized).not.toContain(secret)
      expect(serialized).not.toContain("Authorization")
      expect(serialized).not.toContain(rawMarker)
      expect(serialized).not.toContain(chineseMsg)
    }

    const failedState: SubscriptionState = {
      kind: "failed",
      error: {
        message: ZAI_FAILURE_MESSAGES.unavailable,
        code: ZAI_FAILURE_CODES.unavailable,
      },
    }
    const view = renderDetailsCompat(failedState, () => "30.12.2026, 12:00")
    expect(view.container.textContent).toContain(ZAI_FAILURE_MESSAGES.unavailable)
    expect(view.container.textContent).not.toContain(secret)
    expect(view.container.textContent).not.toContain(rawMarker)
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled()
  })

  it("propagates cancellation and leaves non-zai providers unsupported with zero fetches", async () => {
    const harness = await createHarness()
    harness.setHandler(async () => hangingResponse())
    const controller = new AbortController()
    const request = harness.handlers.fetchStatus(
      { providerID: ZAI_CODING_PLAN_PROVIDER_ID },
      callContext(controller.signal),
    )
    await flushMicrotasks(20)
    controller.abort()
    await expect(request).rejects.toMatchObject({ name: "AbortError" })
    expect(harness.transport.calls).toHaveLength(1)

    for (const otherProvider of ["other-provider", "zai"]) {
      const other = await createHarness()
      await expect(
        other.handlers.fetchStatus({ providerID: otherProvider }, callContext()),
      ).resolves.toEqual({ status: "unsupported" })
      expect(other.transport.calls).toHaveLength(0)
    }
  })

  it("uses a changed active credential on the next RPC retrieval with the raw key header", async () => {
    const harness = await createHarness("first-key")
    await fetchResult(harness)
    harness.setKey("second-key")
    await fetchResult(harness)

    expect(harness.transport.calls[0]?.headers.Authorization).toBe("first-key")
    expect(harness.transport.calls[0]?.headers.Authorization).not.toContain("Bearer")
    expect(harness.transport.calls[1]?.headers.Authorization).toBe("second-key")
  })
})
