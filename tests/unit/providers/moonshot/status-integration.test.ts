import { render, screen } from "@solidjs/testing-library"
import { createComponent } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import type { ProviderStatusResult, SubscriptionState } from "../../../../src/core/index.ts"
import { DetailsDialog } from "../../../../src/gui/dialog.tsx"
import { createProductionAdapters } from "../../../../src/providers/index.ts"
import {
  MOONSHOT_AI_CN,
  MOONSHOT_AI_GLOBAL,
  type MoonshotPlatform,
} from "../../../../src/providers/moonshot/index.ts"
import { resolveOpenCodeApiKey } from "../../../../src/server/credentials.ts"
import { createServerPlugin } from "../../../../src/server/plugin.ts"
import {
  balanceResponse,
  createRecordingTransport,
  hangingResponse,
  jsonResponse,
  type MoonshotTransportHandler,
} from "../../../helpers/moonshot.ts"
import { fakeUi, translate } from "../../../helpers/ui.tsx"

interface Handlers {
  readonly listProviders: (input: unknown, context: unknown) => Promise<unknown>
  readonly fetchStatus: (input: unknown, context: unknown) => Promise<unknown>
}

const secret = "sk-status-integration-secret"
const rawMarker = "RAW_STATUS_BODY"

interface PlatformFixture {
  readonly platform: MoonshotPlatform
  readonly transport: ReturnType<typeof createRecordingTransport>
  setKey(next: string | undefined): void
  setHandler(next: MoonshotTransportHandler): void
  resolveKey(): string | undefined
}

function makeFixture(platform: MoonshotPlatform, initialKey: string | undefined): PlatformFixture {
  let apiKey: string | undefined = initialKey
  let handler: MoonshotTransportHandler = async () => jsonResponse(balanceResponse())
  const transport = createRecordingTransport(async (request) => handler(request))
  return {
    platform,
    transport,
    setKey: (next: string | undefined) => {
      apiKey = next
    },
    setHandler: (next: MoonshotTransportHandler) => {
      handler = next
    },
    resolveKey: () => apiKey,
  }
}

interface Harness {
  readonly handlers: Handlers
  readonly fixtures: readonly [PlatformFixture, PlatformFixture]
  setKey(platform: MoonshotPlatform, next: string | undefined): void
  setHandler(platform: MoonshotPlatform, next: MoonshotTransportHandler): void
}

async function createHarness(initialKey: string | undefined = secret): Promise<Harness> {
  const globalFixture = makeFixture(MOONSHOT_AI_GLOBAL, initialKey)
  const chinaFixture = makeFixture(MOONSHOT_AI_CN, initialKey)
  const fixtures: readonly [PlatformFixture, PlatformFixture] = [globalFixture, chinaFixture]

  const registered: Handlers[] = []
  const context = {
    options: {},
    provider: {
      async get(input: { providerID: string }) {
        return { data: { integrationID: input.providerID } }
      },
    },
    integration: {
      connection: {
        async active(integrationID: string) {
          return { type: "credential", id: integrationID, label: "Moonshot", method: "key" }
        },
        async resolve(connection: { readonly id: string }) {
          const fixture = fixtures.find((fixture) => fixture.platform.providerID === connection.id)
          const key = fixture?.resolveKey()
          return key === undefined ? undefined : { type: "key", key }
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
    id: "moonshot-status-test",
    adapters: (_options, ctx) =>
      createProductionAdapters({
        deepseek: {
          credentials: {
            resolveApiKey: (signal) => resolveOpenCodeApiKey(ctx, "deepseek", signal),
          },
          fetch: () => {
            throw new Error("the deepseek transport must not be exercised by this harness")
          },
        },
        zaiCodingPlan: {
          credentials: {
            resolveApiKey: (signal) => resolveOpenCodeApiKey(ctx, "zai-coding-plan", signal),
          },
          fetch: () => {
            throw new Error("the zai transport must not be exercised by this harness")
          },
          clock: () => 0,
        },
        moonshotAi: {
          platform: MOONSHOT_AI_GLOBAL,
          credentials: {
            resolveApiKey: (signal) =>
              resolveOpenCodeApiKey(ctx, MOONSHOT_AI_GLOBAL.providerID, signal),
          },
          fetch: globalFixture.transport.fetch,
        },
        moonshotAiCn: {
          platform: MOONSHOT_AI_CN,
          credentials: {
            resolveApiKey: (signal) =>
              resolveOpenCodeApiKey(ctx, MOONSHOT_AI_CN.providerID, signal),
          },
          fetch: chinaFixture.transport.fetch,
        },
      }),
  })
  await plugin.setup(context)
  const handlers = registered[0]
  if (handlers === undefined) throw new Error("handlers missing")

  return {
    handlers,
    fixtures,
    setKey: (platform, next) => {
      fixtures.find((fixture) => fixture.platform === platform)?.setKey(next)
    },
    setHandler: (platform, next) => {
      fixtures.find((fixture) => fixture.platform === platform)?.setHandler(next)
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
  harness: Harness,
  platform: MoonshotPlatform,
  context = callContext(),
): Promise<ProviderStatusResult> {
  return (await harness.handlers.fetchStatus(
    { providerID: platform.providerID },
    context,
  )) as ProviderStatusResult
}

describe("Moonshot production status integration", () => {
  it("serves loaded and insufficient results through the status RPC handler and dialog", async () => {
    const harness = await createHarness()

    await expect(harness.handlers.listProviders({}, callContext())).resolves.toEqual({
      providerIDs: ["deepseek", "zai-coding-plan", "moonshotai", "moonshotai-cn"],
    })

    const loaded = await fetchResult(harness, MOONSHOT_AI_GLOBAL)
    expect(loaded).toMatchObject({ status: "loaded", pillText: "$49.59" })
    if (loaded.status !== "loaded") throw new Error("expected loaded")
    expect(loaded.detailText).toContain("USD")
    expect(loaded.detailText).toContain("Sufficient for API calls: Yes")

    const chinaLoaded = await fetchResult(harness, MOONSHOT_AI_CN)
    expect(chinaLoaded).toMatchObject({ status: "loaded", pillText: "¥49.59" })
    if (chinaLoaded.status !== "loaded") throw new Error("expected loaded")
    expect(chinaLoaded.detailText).toContain("CNY")
    expect(chinaLoaded.detailText).not.toContain("USD")

    const state: SubscriptionState = { kind: "loaded", ...chinaLoaded, lastSuccessAt: 1 }
    const { container } = render(() =>
      createComponent(DetailsDialog, {
        state: () => state,
        t: translate,
        ui: fakeUi,
        onClose: vi.fn(),
        onClosed: vi.fn(),
        formatTime: () => "30.12.2026, 12:00",
      }),
    )
    expect(screen.getByTestId("dialog")).toHaveAttribute("data-title", "Subscription status")
    expect(container.textContent).toContain("CNY")
    expect(container.textContent).not.toContain(secret)

    harness.setHandler(MOONSHOT_AI_CN, async () =>
      jsonResponse(balanceResponse({ available_balance: 0 })),
    )
    const insufficient = await fetchResult(harness, MOONSHOT_AI_CN)
    expect(insufficient).toMatchObject({
      status: "loaded",
      pillText: "Insufficient balance",
    })
    if (insufficient.status !== "loaded") throw new Error("expected loaded")
    expect(insufficient.detailText).toContain("Sufficient for API calls: No")
  })

  it("decides insufficiency from the displayed rounded balance at the boundary", async () => {
    const harness = await createHarness()
    harness.setHandler(MOONSHOT_AI_GLOBAL, async () =>
      jsonResponse(balanceResponse({ available_balance: 0.004 })),
    )

    const belowCent = await fetchResult(harness, MOONSHOT_AI_GLOBAL)
    expect(belowCent).toMatchObject({ status: "loaded", pillText: "Insufficient balance" })
    if (belowCent.status !== "loaded") throw new Error("expected loaded")
    expect(belowCent.detailText).toContain("Available balance: $0.00")
    expect(belowCent.detailText).toContain("Sufficient for API calls: No")

    harness.setHandler(MOONSHOT_AI_GLOBAL, async () =>
      jsonResponse(balanceResponse({ available_balance: 0.006 })),
    )
    const oneCent = await fetchResult(harness, MOONSHOT_AI_GLOBAL)
    expect(oneCent).toMatchObject({ status: "loaded", pillText: "$0.01" })
    if (oneCent.status !== "loaded") throw new Error("expected loaded")
    expect(oneCent.detailText).toContain("Sufficient for API calls: Yes")
  })

  it("maps every failure mode to the exact safe RPC result without leaking data", async () => {
    const consoleSpies = [
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
    ]
    for (const platform of [MOONSHOT_AI_GLOBAL, MOONSHOT_AI_CN]) {
      const harness = await createHarness()
      const displayName = platform.displayName

      harness.setKey(platform, undefined)
      const missing = await fetchResult(harness, platform)
      expect(missing).toEqual({
        status: "failed",
        error: {
          message: `${displayName} API key is not configured. Connect the ${displayName} provider in OpenCode.`,
          code: `${platform.providerID}.credential_missing`,
        },
      })

      const scenarios: readonly [() => void, MoonshotTransportHandler, string, string][] = [
        [
          () => harness.setKey(platform, secret),
          async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, 401),
          `${displayName} rejected the API key. Reconnect the ${displayName} provider in OpenCode.`,
          `${platform.providerID}.credential_rejected`,
        ],
        [
          () => harness.setKey(platform, secret),
          async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, 429),
          `${displayName} rate limit reached. Try again later.`,
          `${platform.providerID}.rate_limited`,
        ],
        [
          () => harness.setKey(platform, secret),
          async () => {
            throw new Error(`network ${secret} ${rawMarker}`)
          },
          `${displayName} is temporarily unavailable. Try again later.`,
          `${platform.providerID}.unavailable`,
        ],
        [
          () => harness.setKey(platform, secret),
          async () => jsonResponse({ raw: `${rawMarker} ${secret}`, code: 0 }),
          `${displayName} returned an unexpected balance response.`,
          `${platform.providerID}.unexpected_response`,
        ],
      ]
      for (const [prepare, handler, message, code] of scenarios) {
        prepare()
        harness.setHandler(platform, handler)
        const result = await fetchResult(harness, platform)
        expect(result).toEqual({ status: "failed", error: { message, code } })
        const serialized = JSON.stringify(result)
        expect(serialized).not.toContain(secret)
        expect(serialized).not.toContain("Authorization")
        expect(serialized).not.toContain(rawMarker)
      }
      for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled()
    }
  })

  it("keeps platform isolation: each instance sends only its key to its own URL", async () => {
    const harness = await createHarness()
    harness.setKey(MOONSHOT_AI_GLOBAL, "global-only-key")
    harness.setKey(MOONSHOT_AI_CN, "china-only-key")

    const globalResult = await fetchResult(harness, MOONSHOT_AI_GLOBAL)
    expect(globalResult).toMatchObject({ status: "loaded", pillText: "$49.59" })
    const [globalFixture, chinaFixture] = harness.fixtures
    expect(globalFixture?.transport.calls).toHaveLength(1)
    expect(globalFixture?.transport.calls[0]?.url).toBe(MOONSHOT_AI_GLOBAL.balanceUrl)
    expect(globalFixture?.transport.calls[0]?.headers.Authorization).toBe("Bearer global-only-key")
    expect(chinaFixture?.transport.calls).toHaveLength(0)

    const chinaResult = await fetchResult(harness, MOONSHOT_AI_CN)
    expect(chinaResult).toMatchObject({ status: "loaded", pillText: "¥49.59" })
    if (chinaResult.status !== "loaded") throw new Error("expected loaded")
    expect(chinaResult.detailText).toContain("CNY")
    expect(chinaFixture?.transport.calls).toHaveLength(1)
    expect(chinaFixture?.transport.calls[0]?.url).toBe(MOONSHOT_AI_CN.balanceUrl)
    expect(chinaFixture?.transport.calls[0]?.headers.Authorization).toBe("Bearer china-only-key")
    expect(globalFixture?.transport.calls).toHaveLength(1)
  })

  it("maps a cross-platform key rejection to the receiving platform's safe message", async () => {
    const harness = await createHarness("mismatched-key")
    harness.setHandler(MOONSHOT_AI_CN, async () => jsonResponse({ raw: rawMarker }, 401))

    const result = await fetchResult(harness, MOONSHOT_AI_CN)
    expect(result).toEqual({
      status: "failed",
      error: {
        message:
          "Moonshot AI (China) rejected the API key. Reconnect the Moonshot AI (China) provider in OpenCode.",
        code: "moonshotai-cn.credential_rejected",
      },
    })
    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain("mismatched-key")
    expect(serialized).not.toContain(rawMarker)
  })

  it("leaves non-Moonshot providers unsupported or served elsewhere with zero Moonshot fetches", async () => {
    const harness = await createHarness()

    for (const providerID of ["kimi-code-plan-global", "kimi-code-plan-cn"]) {
      await expect(harness.handlers.fetchStatus({ providerID }, callContext())).resolves.toEqual({
        status: "unsupported",
      })
    }
    const deepseekResult = (await harness.handlers.fetchStatus(
      { providerID: "deepseek" },
      callContext(),
    )) as ProviderStatusResult
    expect(deepseekResult.status).toBe("failed")
    expect(deepseekResult.status === "failed" && deepseekResult.error.code).toBe(
      "deepseek.credential_missing",
    )
    const zaiResult = (await harness.handlers.fetchStatus(
      { providerID: "zai-coding-plan" },
      callContext(),
    )) as ProviderStatusResult
    expect(zaiResult.status).toBe("failed")
    expect(zaiResult.status === "failed" && zaiResult.error.code).toBe(
      "zai-coding-plan.credential_missing",
    )

    const [globalFixture, chinaFixture] = harness.fixtures
    expect(globalFixture?.transport.calls).toHaveLength(0)
    expect(chinaFixture?.transport.calls).toHaveLength(0)
  })

  it("propagates cancellation and uses a changed active credential on the next retrieval", async () => {
    const harness = await createHarness("first-key")
    await fetchResult(harness, MOONSHOT_AI_GLOBAL)
    harness.setKey(MOONSHOT_AI_GLOBAL, "second-key")
    await fetchResult(harness, MOONSHOT_AI_GLOBAL)
    const [globalFixture] = harness.fixtures
    expect(globalFixture?.transport.calls[0]?.headers.Authorization).toBe("Bearer first-key")
    expect(globalFixture?.transport.calls[1]?.headers.Authorization).toBe("Bearer second-key")

    harness.setHandler(MOONSHOT_AI_GLOBAL, async () => hangingResponse())
    const controller = new AbortController()
    const request = harness.handlers.fetchStatus(
      { providerID: "moonshotai" },
      callContext(controller.signal),
    )
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
    controller.abort()
    await expect(request).rejects.toMatchObject({ name: "AbortError" })
  })
})
