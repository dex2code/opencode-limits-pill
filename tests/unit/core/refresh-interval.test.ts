import { describe, expect, it } from "vitest"
import {
  type ActiveTarget,
  type ProviderStatusResult,
  SubscriptionController,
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

function setup(interval: () => number, handler: () => Promise<ProviderStatusResult>) {
  const scheduler = new ManualScheduler()
  const client = createFakeStatusClient(["provider-a"], handler)
  const controller = new SubscriptionController({
    client,
    target,
    clock: new ManualClock(1_000),
    scheduler,
    intervalSeconds: interval,
  })
  return { controller, scheduler, client }
}

describe("refresh interval scheduling", () => {
  it("starts the interval after the request completes, not when it starts", async () => {
    const pending = deferred<ProviderStatusResult>()
    const { controller, scheduler } = setup(
      () => 180,
      () => pending.promise,
    )

    controller.start()
    expect(scheduler.active).toHaveLength(0)

    pending.resolve({ status: "loaded", pillText: "42% left", detailText: "detail" })
    await flushMicrotasks()
    expect(scheduler.active).toHaveLength(1)
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)
  })

  it("uses a changed interval for the next cycle without a restart", async () => {
    let interval = 180
    const { controller, scheduler } = setup(
      () => interval,
      async () => ({ status: "loaded", pillText: "42% left", detailText: "detail" }),
    )

    controller.start()
    await flushMicrotasks()
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)

    interval = 60
    controller.reschedule()
    expect(scheduler.active[0]?.milliseconds).toBe(60_000)
  })

  it("does not overlap requests when the interval changes during a request", async () => {
    let interval = 180
    const pending = deferred<ProviderStatusResult>()
    const { controller, scheduler, client } = setup(
      () => interval,
      () => pending.promise,
    )

    controller.start()
    interval = 60
    controller.reschedule()
    expect(client.calls).toHaveLength(1)
    expect(scheduler.active).toHaveLength(0)

    pending.resolve({ status: "loaded", pillText: "42% left", detailText: "detail" })
    await flushMicrotasks()
    expect(client.calls).toHaveLength(1)
    expect(scheduler.active[0]?.milliseconds).toBe(60_000)
  })

  it("does not refresh while hidden or after disposal", async () => {
    const { controller, scheduler } = setup(
      () => 180,
      async () => ({ status: "loaded", pillText: "42% left", detailText: "detail" }),
    )

    expect(controller.state).toEqual({ kind: "hidden" })
    expect(scheduler.active).toHaveLength(0)

    controller.dispose()
    controller.start()
    expect(scheduler.active).toHaveLength(0)
  })

  it("normalizes an invalid stored interval to 180 seconds", async () => {
    const { controller, scheduler } = setup(
      () => 1,
      async () => ({ status: "loaded", pillText: "42% left", detailText: "detail" }),
    )

    controller.start()
    await flushMicrotasks()
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)
  })
})
