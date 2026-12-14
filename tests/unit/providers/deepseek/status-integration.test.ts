import { render, screen } from "@solidjs/testing-library"
import { createComponent } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import type { ProviderStatusResult, SubscriptionState } from "../../../../src/core/index.ts"
import { DetailsDialog } from "../../../../src/gui/dialog.tsx"
import { projectPill } from "../../../../src/gui/pill.ts"
import {
  DEEPSEEK_FAILURE_CODES,
  DEEPSEEK_FAILURE_MESSAGES,
  DEEPSEEK_PROVIDER_ID,
} from "../../../../src/providers/deepseek/constants.ts"
import { createProductionAdapters } from "../../../../src/providers/index.ts"
import { MOONSHOT_AI_CN, MOONSHOT_AI_GLOBAL } from "../../../../src/providers/moonshot/index.ts"
import { resolveOpenCodeApiKey } from "../../../../src/server/credentials.ts"
import { createServerPlugin } from "../../../../src/server/plugin.ts"
import {
  balanceResponse,
  createRecordingTransport,
  hangingResponse,
  jsonResponse,
  wireEntry,
} from "../../../helpers/deepseek.ts"
import { flushMicrotasks } from "../../../helpers/fakes.ts"
import { fakeUi, translate } from "../../../helpers/ui.tsx"

interface Handlers {
  readonly listProviders: (input: unknown, context: unknown) => Promise<unknown>
  readonly fetchStatus: (input: unknown, context: unknown) => Promise<unknown>
}

const secret = "sk-status-integration-secret"
const rawMarker = "RAW_STATUS_BODY"

async function createHarness(initialKey: string | undefined = secret) {
  let apiKey: string | undefined = initialKey
  let handler: Parameters<typeof createRecordingTransport>[0] = async () =>
    jsonResponse(balanceResponse([wireEntry()], true))
  const transport = createRecordingTransport(async (request) => handler(request))
  const registered: Handlers[] = []
  const context = {
    options: {},
    provider: {
      async get() {
        return { data: { integrationID: DEEPSEEK_PROVIDER_ID } }
      },
    },
    integration: {
      connection: {
        async active() {
          return { type: "credential", id: "cred-1", label: "DeepSeek", method: "key" }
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
            resolveApiKey: (signal) => resolveOpenCodeApiKey(ctx, DEEPSEEK_PROVIDER_ID, signal),
          },
          fetch: transport.fetch,
        },
        zaiCodingPlan: {
          credentials: {
            resolveApiKey: () => {
              throw new Error("the zai adapter must not be exercised by this harness")
            },
          },
          fetch: () => {
            throw new Error("the zai adapter must not be exercised by this harness")
          },
          clock: () => 0,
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
    { providerID: DEEPSEEK_PROVIDER_ID },
    context,
  )) as ProviderStatusResult
}

describe("DeepSeek production status integration", () => {
  it("serves loaded and insufficient results through the status RPC handler and dialog", async () => {
    const harness = await createHarness()

    await expect(harness.handlers.listProviders({}, callContext())).resolves.toEqual({
      providerIDs: ["deepseek", "zai-coding-plan", "moonshotai", "moonshotai-cn"],
    })

    const loaded = await fetchResult(harness)
    expect(loaded).toMatchObject({
      status: "loaded",
      pillText: "$110.00",
    })
    if (loaded.status !== "loaded") throw new Error("expected loaded")
    expect(loaded.detailText).toContain("Sufficient for API calls: Yes")

    const pill = projectPill(
      { kind: "loaded", ...loaded, lastSuccessAt: 1 },
      { t: (key) => key, onOpen: () => undefined },
    )
    expect(pill?.label).toBe("$110.00")
    expect(pill?.run).toBeDefined()

    const state: SubscriptionState = { kind: "loaded", ...loaded, lastSuccessAt: 1 }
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
    expect(container.textContent).not.toContain(secret)

    harness.setHandler(async () => jsonResponse(balanceResponse([wireEntry()], false)))
    const insufficient = await fetchResult(harness)
    expect(insufficient).toMatchObject({
      status: "loaded",
      pillText: "Insufficient balance",
    })
    if (insufficient.status !== "loaded") throw new Error("expected loaded")
    expect(insufficient.detailText).toContain("Sufficient for API calls: No")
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
        message: DEEPSEEK_FAILURE_MESSAGES.credentialMissing,
        code: DEEPSEEK_FAILURE_CODES.credentialMissing,
      },
    })

    const scenarios: readonly [() => void, string, string][] = [
      [
        () => harness.setKey(secret),
        DEEPSEEK_FAILURE_MESSAGES.credentialRejected,
        DEEPSEEK_FAILURE_CODES.credentialRejected,
      ],
      [
        () => harness.setKey(secret),
        DEEPSEEK_FAILURE_MESSAGES.insufficientBalance,
        DEEPSEEK_FAILURE_CODES.insufficientBalance,
      ],
      [
        () => harness.setKey(secret),
        DEEPSEEK_FAILURE_MESSAGES.rateLimited,
        DEEPSEEK_FAILURE_CODES.rateLimited,
      ],
      [
        () => harness.setKey(secret),
        DEEPSEEK_FAILURE_MESSAGES.unavailable,
        DEEPSEEK_FAILURE_CODES.unavailable,
      ],
      [
        () => harness.setKey(secret),
        DEEPSEEK_FAILURE_MESSAGES.unexpectedResponse,
        DEEPSEEK_FAILURE_CODES.unexpectedResponse,
      ],
    ]
    const handlers = [
      async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, 401),
      async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, 402),
      async () => jsonResponse({ raw: `${rawMarker} ${secret}` }, 429),
      async () => {
        throw new Error(`network ${secret} ${rawMarker}`)
      },
      async () => jsonResponse({ raw: `${rawMarker} ${secret}`, is_available: true }),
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
    }

    const failedState: SubscriptionState = {
      kind: "failed",
      error: {
        message: DEEPSEEK_FAILURE_MESSAGES.unavailable,
        code: DEEPSEEK_FAILURE_CODES.unavailable,
      },
    }
    const { container } = render(() =>
      createComponent(DetailsDialog, {
        state: () => failedState,
        t: translate,
        ui: fakeUi,
        onClose: vi.fn(),
        onClosed: vi.fn(),
        formatTime: () => "30.12.2026, 12:00",
      }),
    )
    expect(container.textContent).toContain(DEEPSEEK_FAILURE_MESSAGES.unavailable)
    expect(container.textContent).not.toContain(secret)
    expect(container.textContent).not.toContain(rawMarker)
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled()
  })

  it("propagates cancellation and leaves non-deepseek providers unsupported with zero fetches", async () => {
    const harness = await createHarness()
    harness.setHandler(async () => hangingResponse())
    const controller = new AbortController()
    const request = harness.handlers.fetchStatus(
      { providerID: DEEPSEEK_PROVIDER_ID },
      callContext(controller.signal),
    )
    await flushMicrotasks(20)
    controller.abort()
    await expect(request).rejects.toMatchObject({ name: "AbortError" })
    expect(harness.transport.calls).toHaveLength(1)

    const other = await createHarness()
    await expect(
      other.handlers.fetchStatus({ providerID: "other-provider" }, callContext()),
    ).resolves.toEqual({ status: "unsupported" })
    expect(other.transport.calls).toHaveLength(0)
  })

  it("uses a changed active credential on the next RPC retrieval", async () => {
    const harness = await createHarness("first-key")
    await fetchResult(harness)
    harness.setKey("second-key")
    await fetchResult(harness)

    expect(harness.transport.calls[0]?.headers.Authorization).toBe("Bearer first-key")
    expect(harness.transport.calls[1]?.headers.Authorization).toBe("Bearer second-key")
  })
})
