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
  const inFlight: boolean[] = []
  const instance = new SubscriptionController({
    client,
    target,
    clock,
    scheduler,
    intervalSeconds: () => intervalSeconds,
    onStateChange: (state) => states.push(state),
    onInFlightChange: (value) => inFlight.push(value),
  })
  return { instance, scheduler, clock, client, states, inFlight }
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

describe("SubscriptionController manual refresh", () => {
  it("ignores refresh before start, after dispose, and while an attempt is in flight", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, client } = controller(() => pending.promise)

    instance.refresh()
    expect(client.calls).toHaveLength(0)

    instance.start()
    instance.refresh()
    expect(client.calls).toHaveLength(1)

    instance.dispose()
    instance.refresh()
    expect(client.calls).toHaveLength(1)
  })

  it("emits no state at refresh start and keeps the display until the attempt settles", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, states } = controller(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "detail" }
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()
    expect(instance.state.kind).toBe("loaded")
    const statesBeforeRefresh = states.length

    instance.refresh()
    expect(states).toHaveLength(statesBeforeRefresh)
    expect(instance.state.kind).toBe("loaded")

    pending.resolve({ status: "loaded", pillText: "fresh", detailText: "fresh" })
    await flushMicrotasks()
    expect(instance.state).toEqual({
      kind: "loaded",
      pillText: "fresh",
      detailText: "fresh",
      lastSuccessAt: 1_000,
    })
  })

  it("reports in-flight transitions exactly once per attempt for every origin", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, scheduler, inFlight } = controller(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "first", detailText: "first" }
      if (attempt === 2) throw new ProviderAdapterError("periodic failure")
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()
    expect(inFlight).toEqual([true, false])

    scheduler.runNext()
    await flushMicrotasks()
    expect(inFlight).toEqual([true, false, true, false])

    instance.refresh()
    expect(inFlight).toEqual([true, false, true, false, true])

    pending.resolve({ status: "loaded", pillText: "fresh", detailText: "fresh" })
    await flushMicrotasks()
    expect(inFlight).toEqual([true, false, true, false, true, false])
  })

  it("exposes the in-flight flag on the controller", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance } = controller(() => pending.promise)

    expect(instance.inFlight).toBe(false)

    instance.start()
    expect(instance.inFlight).toBe(true)

    pending.resolve({ status: "loaded", pillText: "42% left", detailText: "detail" })
    await flushMicrotasks()
    expect(instance.inFlight).toBe(false)
  })

  it("cancels the pending refresh on manual refresh and reschedules from completion", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, scheduler } = controller(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "detail" }
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()
    const scheduled = scheduler.active[0]
    expect(scheduled?.milliseconds).toBe(180_000)

    instance.refresh()
    expect(scheduled?.cancelled).toBe(true)
    expect(scheduler.active).toHaveLength(0)

    pending.resolve({ status: "loaded", pillText: "fresh", detailText: "fresh" })
    await flushMicrotasks()
    expect(scheduler.active).toHaveLength(1)
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)
  })

  it("discards the outcome of a manual refresh when disposed mid-flight", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, client, scheduler } = controller(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "detail" }
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()
    const loaded = instance.state

    instance.refresh()
    const call = client.calls[1]
    expect(call).toBeDefined()

    instance.dispose()
    expect(call?.signal.aborted).toBe(true)
    expect(scheduler.active).toHaveLength(0)

    pending.resolve({ status: "loaded", pillText: "late", detailText: "late" })
    await flushMicrotasks()
    expect(instance.state).toEqual(loaded)
  })

  it("hides and stops scheduling when a manual refresh reports an unsupported provider", async () => {
    const { instance, scheduler, client } = controller(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "detail" }
      return { status: "unsupported" }
    })

    instance.start()
    await flushMicrotasks()

    instance.refresh()
    await flushMicrotasks()

    expect(instance.state).toEqual({ kind: "hidden" })
    expect(scheduler.active).toHaveLength(0)

    instance.refresh()
    await flushMicrotasks()
    expect(client.calls).toHaveLength(2)
  })
})

describe("SubscriptionController manual refresh from failure", () => {
  it("turns a manual success from the failure state into the loaded display", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, clock, states } = controller(async (attempt) => {
      if (attempt === 1) throw new ProviderAdapterError("first failure")
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()
    expect(instance.state).toEqual({ kind: "failed", error: { message: "first failure" } })
    states.length = 0

    clock.advance(5_000)
    instance.refresh()
    pending.resolve({ status: "loaded", pillText: "42% left", detailText: "fresh detail" })
    await flushMicrotasks()

    expect(instance.state).toEqual({
      kind: "loaded",
      pillText: "42% left",
      detailText: "fresh detail",
      lastSuccessAt: 6_000,
    })
    expect(states).toEqual([instance.state])
  })

  it("keeps the failure display and the latest error when a manual refresh fails again", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, clock } = controller(async (attempt) => {
      if (attempt === 1) throw new ProviderAdapterError("first failure")
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()
    clock.advance(5_000)

    instance.refresh()
    pending.reject(new ProviderAdapterError("retry failure"))
    await flushMicrotasks()

    expect(instance.state).toEqual({ kind: "failed", error: { message: "retry failure" } })
  })

  it("starts exactly one attempt when the refresh control is activated repeatedly", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, client } = controller(async (attempt) => {
      if (attempt === 1) throw new ProviderAdapterError("first failure")
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()

    instance.refresh()
    instance.refresh()
    instance.refresh()
    expect(client.calls).toHaveLength(2)

    pending.resolve({ status: "loaded", pillText: "42% left", detailText: "fresh" })
    await flushMicrotasks()
    expect(instance.state.kind).toBe("loaded")
  })
})

describe("SubscriptionController manual refresh from stale", () => {
  function staleController(handler: (attempt: number) => Promise<ProviderStatusResult>) {
    const harness = controller(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "old detail" }
      if (attempt === 2) throw new ProviderAdapterError("periodic failure")
      return handler(attempt)
    })

    return harness
  }

  async function startStale(harness: ReturnType<typeof staleController>) {
    harness.instance.start()
    await flushMicrotasks()
    harness.scheduler.runNext()
    await flushMicrotasks()
    expect(harness.instance.state).toEqual({
      kind: "stale",
      pillText: "42% left",
      detailText: "old detail",
      error: { message: "periodic failure" },
      lastSuccessAt: 1_000,
    })
  }

  it("keeps the retained snapshot untouched while the manual attempt is in flight", async () => {
    const pending = deferred<ProviderStatusResult>()
    const harness = staleController(() => pending.promise)
    await startStale(harness)

    harness.instance.refresh()
    expect(harness.instance.state).toEqual({
      kind: "stale",
      pillText: "42% left",
      detailText: "old detail",
      error: { message: "periodic failure" },
      lastSuccessAt: 1_000,
    })

    pending.resolve({ status: "loaded", pillText: "fresh", detailText: "fresh" })
    await flushMicrotasks()
  })

  it("turns a manual success from the stale state into a fully fresh loaded display", async () => {
    const pending = deferred<ProviderStatusResult>()
    const harness = staleController(() => pending.promise)
    await startStale(harness)

    harness.clock.advance(5_000)
    harness.instance.refresh()
    pending.resolve({
      status: "loaded",
      pillText: "64% left",
      detailText: "fresh detail",
      detailTitle: "GLM Coding Plan Lite",
    })
    await flushMicrotasks()

    expect(harness.instance.state).toEqual({
      kind: "loaded",
      pillText: "64% left",
      detailText: "fresh detail",
      detailTitle: "GLM Coding Plan Lite",
      lastSuccessAt: 6_000,
    })
    expect(Object.keys(harness.instance.state)).not.toContain("error")
  })

  it("retains the stale data and reports the latest error when the manual attempt fails", async () => {
    const pending = deferred<ProviderStatusResult>()
    const harness = staleController(() => pending.promise)
    await startStale(harness)

    harness.clock.advance(5_000)
    harness.instance.refresh()
    pending.reject(new ProviderAdapterError("retry failure"))
    await flushMicrotasks()

    expect(harness.instance.state).toEqual({
      kind: "stale",
      pillText: "42% left",
      detailText: "old detail",
      error: { message: "retry failure" },
      lastSuccessAt: 1_000,
    })
  })
})

describe("SubscriptionController manual refresh from loaded", () => {
  it("replaces healthy data with the fresh response on a manual success", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance, clock } = controller(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "old data" }
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()

    clock.advance(5_000)
    instance.refresh()
    pending.resolve({ status: "loaded", pillText: "64% left", detailText: "fresh data" })
    await flushMicrotasks()

    expect(instance.state).toEqual({
      kind: "loaded",
      pillText: "64% left",
      detailText: "fresh data",
      lastSuccessAt: 6_000,
    })
  })

  it("turns the healthy display stale on a manual failure, like a failed scheduled refresh", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { instance } = controller(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "old data" }
      return pending.promise
    })

    instance.start()
    await flushMicrotasks()

    instance.refresh()
    pending.reject(new ProviderAdapterError("manual failure"))
    await flushMicrotasks()

    expect(instance.state).toEqual({
      kind: "stale",
      pillText: "42% left",
      detailText: "old data",
      error: { message: "manual failure" },
      lastSuccessAt: 1_000,
    })
  })
})
