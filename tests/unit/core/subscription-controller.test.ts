import { describe, expect, it } from "vitest"
import {
  type ActiveTarget,
  ProviderAdapterError,
  type ProviderStatusResult,
  SubscriptionController,
  type SubscriptionState,
} from "../../../src/core/index.ts"
import {
  createFakeStatusClient,
  deferred,
  flushMicrotasks,
  ManualClock,
  ManualScheduler,
} from "../../helpers/fakes.ts"

const target: ActiveTarget = {
  sessionKey: "session-1",
  providerID: "provider-a",
  modelID: "model-a",
}

function controller(
  result: (attempt: number) => Promise<ProviderStatusResult>,
  intervalSeconds = 180,
) {
  const scheduler = new ManualScheduler()
  const clock = new ManualClock(1_000)
  let attempt = 0
  const client = createFakeStatusClient(["provider-a"], async () => {
    attempt += 1
    return result(attempt)
  })
  const states: SubscriptionState[] = []
  const instance = new SubscriptionController({
    client,
    target,
    clock,
    scheduler,
    intervalSeconds: () => intervalSeconds,
    onStateChange: (state) => states.push(state),
  })
  return { instance, scheduler, clock, client, states }
}

describe("SubscriptionController", () => {
  it("starts retrieving, fetches immediately, and schedules the default interval after completion", async () => {
    const { instance, scheduler, states } = controller(async () => ({
      status: "loaded",
      pillText: "42% left",
      detailText: "Hourly limit",
    }))

    instance.start()
    expect(states[0]).toEqual({ kind: "retrieving" })
    expect(scheduler.active).toHaveLength(0)

    await flushMicrotasks()

    expect(instance.state).toEqual({
      kind: "loaded",
      pillText: "42% left",
      detailText: "Hourly limit",
      lastSuccessAt: 1_000,
    })
    expect(scheduler.active).toHaveLength(1)
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)
  })

  it("moves from first failure to retry failure and then loaded", async () => {
    const { instance, scheduler, states } = controller(async (attempt) => {
      if (attempt === 1) throw new ProviderAdapterError("first failure")
      if (attempt === 2) throw new ProviderAdapterError("second failure")
      return { status: "loaded", pillText: "42% left", detailText: "detail" }
    })

    instance.start()
    await flushMicrotasks()
    expect(instance.state).toEqual({
      kind: "failed",
      error: { message: "first failure" },
    })

    scheduler.runNext()
    await flushMicrotasks()
    expect(instance.state).toEqual({
      kind: "failed",
      error: { message: "second failure" },
    })

    scheduler.runNext()
    await flushMicrotasks()
    expect(instance.state.kind).toBe("loaded")
    expect(states.some((state) => state.kind === "loaded")).toBe(true)
  })

  it("keeps the last successful text as stale after a periodic failure and recovers", async () => {
    const { instance, scheduler } = controller(async (attempt) => {
      if (attempt === 1) {
        return { status: "loaded", pillText: "42% left", detailText: "old detail" }
      }
      if (attempt === 2) throw new ProviderAdapterError("periodic failure")
      return { status: "loaded", pillText: "new text", detailText: "new detail" }
    })

    instance.start()
    await flushMicrotasks()
    expect(instance.state.kind).toBe("loaded")

    scheduler.runNext()
    await flushMicrotasks()
    expect(instance.state).toEqual({
      kind: "stale",
      pillText: "42% left",
      detailText: "old detail",
      error: { message: "periodic failure" },
      lastSuccessAt: 1_000,
    })

    scheduler.runNext()
    await flushMicrotasks()
    expect(instance.state).toEqual({
      kind: "loaded",
      pillText: "new text",
      detailText: "new detail",
      lastSuccessAt: 1_000,
    })
  })

  it("carries an adapter-supplied detail title into loaded and preserves it in stale", async () => {
    const { instance, scheduler } = controller(async (attempt) => {
      if (attempt === 1) {
        return {
          status: "loaded",
          pillText: "5h usage: 4%",
          detailText: "5-hour window",
          detailTitle: "GLM Coding Plan Lite",
        }
      }
      throw new ProviderAdapterError("refresh failed")
    })

    instance.start()
    await flushMicrotasks()
    expect(instance.state).toEqual({
      kind: "loaded",
      pillText: "5h usage: 4%",
      detailText: "5-hour window",
      detailTitle: "GLM Coding Plan Lite",
      lastSuccessAt: 1_000,
    })

    scheduler.runNext()
    await flushMicrotasks()
    expect(instance.state).toEqual({
      kind: "stale",
      pillText: "5h usage: 4%",
      detailText: "5-hour window",
      detailTitle: "GLM Coding Plan Lite",
      error: { message: "refresh failed" },
      lastSuccessAt: 1_000,
    })
  })

  it("keeps a loaded state without a title free of the detailTitle key", async () => {
    const { instance } = controller(async () => ({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    }))

    instance.start()
    await flushMicrotasks()

    expect(instance.state).toEqual({
      kind: "loaded",
      pillText: "42% left",
      detailText: "detail",
      lastSuccessAt: 1_000,
    })
    expect(Object.keys(instance.state)).not.toContain("detailTitle")
  })

  it("aborts an in-flight request and discards its late result on disposal", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, scheduler, client } = controller(() => pending.promise)

    instance.start()
    const call = client.calls[0]
    expect(call).toBeDefined()

    instance.dispose()
    expect(call?.signal.aborted).toBe(true)
    expect(scheduler.active).toHaveLength(0)

    pending.resolve({ status: "loaded", pillText: "late", detailText: "late" })
    await flushMicrotasks()
    expect(instance.state).toEqual({ kind: "retrieving" })
  })

  it("cancels the pending refresh on disposal after a success", async () => {
    const { instance, scheduler } = controller(async () => ({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    }))

    instance.start()
    await flushMicrotasks()
    const timer = scheduler.active[0]
    expect(timer).toBeDefined()

    instance.dispose()
    expect(timer?.cancelled).toBe(true)
    expect(scheduler.active).toHaveLength(0)
  })

  it("allows only one request in flight", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, scheduler, client } = controller(() => pending.promise)

    instance.start()
    instance.start()
    instance.reschedule()

    expect(client.calls).toHaveLength(1)
    expect(scheduler.active).toHaveLength(0)

    pending.resolve({ status: "loaded", pillText: "42% left", detailText: "detail" })
    await flushMicrotasks()
    expect(client.calls).toHaveLength(1)
    expect(scheduler.active).toHaveLength(1)
  })

  it("normalizes an invalid interval to 180 seconds", async () => {
    const { instance, scheduler } = controller(
      async () => ({ status: "loaded", pillText: "42% left", detailText: "detail" }),
      5,
    )

    instance.start()
    await flushMicrotasks()
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)
  })

  it("reschedules a pending refresh with a changed interval", async () => {
    let interval = 180
    const scheduler = new ManualScheduler()
    const client = createFakeStatusClient(["provider-a"], async () => ({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    }))
    const instance = new SubscriptionController({
      client,
      target,
      clock: new ManualClock(1_000),
      scheduler,
      intervalSeconds: () => interval,
    })

    instance.start()
    await flushMicrotasks()
    const oldTimer = scheduler.active[0]
    expect(oldTimer?.milliseconds).toBe(180_000)

    interval = 60
    instance.reschedule()

    expect(oldTimer?.cancelled).toBe(true)
    expect(scheduler.active).toHaveLength(1)
    expect(scheduler.active[0]?.milliseconds).toBe(60_000)
  })

  it("stops scheduling when the server reports an unsupported provider", async () => {
    const { instance, scheduler } = controller(async () => ({ status: "unsupported" }))

    instance.start()
    await flushMicrotasks()

    expect(instance.state).toEqual({ kind: "hidden" })
    expect(scheduler.active).toHaveLength(0)
  })
})
