import { describe, expect, it } from "vitest"
import {
  hiddenState,
  isDialogOpenable,
  ProviderRegistry,
  type ProviderStatusClient,
  SubscriptionController,
} from "../../../../src/core/index.ts"
import { projectPill } from "../../../../src/gui/pill.ts"
import { deriveActiveTarget } from "../../../../src/gui/setup.ts"
import {
  DEEPSEEK_FAILURE_CODES,
  DEEPSEEK_FAILURE_MESSAGES,
} from "../../../../src/providers/deepseek/constants.ts"
import { createDeepSeekAdapter } from "../../../../src/providers/deepseek/index.ts"
import { StatusService } from "../../../../src/server/status-service.ts"
import {
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
  wireEntry,
} from "../../../helpers/deepseek.ts"
import { flushMicrotasks, ManualClock, ManualScheduler } from "../../../helpers/fakes.ts"

function setupPipeline() {
  let handler = async () => jsonResponse(balanceResponse([wireEntry()], true))
  const transport = createRecordingTransport(async () => handler())
  const adapter = createDeepSeekAdapter({
    credentials: createFakeCredentialSource(),
    fetch: transport.fetch,
  })
  const registry = new ProviderRegistry()
  registry.register(adapter)
  const service = new StatusService(registry)
  const fetchCalls: string[] = []
  const client: ProviderStatusClient = {
    async listProviders() {
      return registry.catalog()
    },
    async fetchStatus(input, options) {
      fetchCalls.push(input.providerID)
      return service.fetchStatus(input.providerID, {
        signal: options?.signal ?? new AbortController().signal,
      })
    },
  }
  return {
    setHandler: (next: typeof handler) => {
      handler = next
    },
    transport,
    client,
    fetchCalls,
  }
}

describe("DeepSeek pill lifecycle", () => {
  it("loads, refreshes, goes stale on failure, and recovers in the existing controller", async () => {
    const pipeline = setupPipeline()
    const scheduler = new ManualScheduler()
    const clock = new ManualClock(100)
    const controller = new SubscriptionController({
      client: pipeline.client,
      target: { sessionKey: "session-a", providerID: "deepseek", modelID: "deepseek-chat" },
      clock,
      scheduler,
      intervalSeconds: () => 180,
    })

    controller.start()
    await flushMicrotasks(20)
    expect(controller.state).toMatchObject({
      kind: "loaded",
      pillText: "$110.00",
      lastSuccessAt: 100,
    })

    clock.set(280)
    pipeline.setHandler(async () =>
      jsonResponse(
        balanceResponse(
          [
            wireEntry({
              total_balance: "75.50",
              granted_balance: "0.00",
              topped_up_balance: "75.50",
            }),
          ],
          true,
        ),
      ),
    )
    scheduler.runNext()
    await flushMicrotasks(20)
    expect(controller.state).toMatchObject({
      kind: "loaded",
      pillText: "$75.50",
      lastSuccessAt: 280,
    })

    pipeline.setHandler(async () => {
      throw new Error("network down")
    })
    clock.set(460)
    scheduler.runNext()
    await flushMicrotasks(20)
    expect(controller.state).toMatchObject({
      kind: "stale",
      pillText: "$75.50",
      lastSuccessAt: 280,
      error: {
        message: DEEPSEEK_FAILURE_MESSAGES.unavailable,
        code: DEEPSEEK_FAILURE_CODES.unavailable,
      },
    })

    pipeline.setHandler(async () => jsonResponse(balanceResponse([wireEntry()], false)))
    clock.set(640)
    scheduler.runNext()
    await flushMicrotasks(20)
    expect(controller.state).toMatchObject({
      kind: "loaded",
      pillText: "Insufficient balance",
      lastSuccessAt: 640,
    })
    expect(isDialogOpenable(controller.state)).toBe(true)
    expect(pipeline.transport.calls).toHaveLength(4)
    controller.dispose()
  })

  it("hides non-deepseek providers and makes zero DeepSeek fetches", async () => {
    const pipeline = setupPipeline()
    const catalog = await pipeline.client.listProviders()
    expect([...catalog]).toEqual(["deepseek"])

    const target = deriveActiveTarget({
      session: { key: "session-a" },
      screen: {
        composer: {
          model: () => ({ providerID: "other-provider", modelID: "deepseek-v4" }),
        },
      },
      catalog,
    })

    expect(target).toBeUndefined()
    expect(pipeline.fetchCalls).toEqual([])
    expect(
      projectPill(hiddenState(), {
        t: (key) => key,
        onOpen: () => undefined,
      }),
    ).toBeUndefined()
  })
})
