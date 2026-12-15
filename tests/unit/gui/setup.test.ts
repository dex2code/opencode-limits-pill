import { describe, expect, it } from "vitest"
import type { ActiveTarget, ProviderStatusResult } from "../../../src/core/index.ts"
import {
  deriveActiveTarget,
  SubscriptionRuntime,
  type TargetDerivationSource,
} from "../../../src/gui/setup.ts"
import {
  createFakeStatusClient,
  deferred,
  flushMicrotasks,
  ManualClock,
  ManualScheduler,
} from "../../helpers/fakes.ts"

const target = (sessionKey: string, providerID: string = "provider-a"): ActiveTarget => ({
  sessionKey,
  providerID,
  modelID: "model-a",
})

function screen(model: { providerID: string; modelID: string; variant?: string } | undefined) {
  return { composer: { model: () => model } }
}

function derivationSource(overrides: Partial<TargetDerivationSource> = {}): TargetDerivationSource {
  return {
    session: { key: "session-a" },
    screen: screen({ providerID: "provider-a", modelID: "model-a" }),
    catalog: new Set(["provider-a"]),
    ...overrides,
  }
}

describe("deriveActiveTarget", () => {
  it("returns undefined without a session or model", () => {
    expect(deriveActiveTarget(derivationSource({ session: undefined }))).toBeUndefined()
    expect(deriveActiveTarget(derivationSource({ screen: undefined }))).toBeUndefined()
    expect(deriveActiveTarget(derivationSource({ screen: screen(undefined) }))).toBeUndefined()
  })

  it("hides providers that are not in the catalog", () => {
    expect(deriveActiveTarget(derivationSource({ catalog: new Set() }))).toBeUndefined()
    expect(
      deriveActiveTarget(derivationSource({ catalog: new Set(["provider-b"]) })),
    ).toBeUndefined()
  })

  it("keys a target by session, provider, model, and variant", () => {
    expect(
      deriveActiveTarget(
        derivationSource({
          screen: screen({ providerID: "provider-a", modelID: "model-b", variant: "high" }),
        }),
      ),
    ).toEqual({
      sessionKey: "session-a",
      providerID: "provider-a",
      modelID: "model-b",
      variant: "high",
    })
  })

  it("starts a new target for a model change within one provider", () => {
    const first = deriveActiveTarget(derivationSource())
    const second = deriveActiveTarget(
      derivationSource({ screen: screen({ providerID: "provider-a", modelID: "model-b" }) }),
    )

    expect(first?.modelID).toBe("model-a")
    expect(second?.modelID).toBe("model-b")
  })

  it("starts a new target for a session change", () => {
    const first = deriveActiveTarget(derivationSource())
    const second = deriveActiveTarget(derivationSource({ session: { key: "session-b" } }))

    expect(first?.sessionKey).toBe("session-a")
    expect(second?.sessionKey).toBe("session-b")
  })
})

describe("SubscriptionRuntime", () => {
  it("stays hidden without a target", () => {
    const scheduler = new ManualScheduler()
    const client = createFakeStatusClient(["provider-a"], async () => ({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    }))
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler,
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
    })

    runtime.setTarget(undefined)
    expect(runtime.state).toEqual({ kind: "hidden" })
    expect(client.calls).toHaveLength(0)
  })

  it("switches targets, aborts the old request, and only lets the new result land", async () => {
    const first = deferred<ProviderStatusResult>()
    const second = deferred<ProviderStatusResult>()
    let call = 0
    const client = createFakeStatusClient(["provider-a", "provider-b"], async () => {
      call += 1
      return call === 1 ? first.promise : second.promise
    })
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler: new ManualScheduler(),
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
    })

    runtime.setTarget(target("session-a", "provider-a"))
    const firstSignal = client.calls[0]?.signal
    runtime.setTarget(target("session-b", "provider-b"))
    expect(firstSignal?.aborted).toBe(true)
    expect(runtime.state).toEqual({ kind: "retrieving" })

    first.resolve({ status: "loaded", pillText: "from-a", detailText: "a" })
    await flushMicrotasks()
    expect(runtime.state).toEqual({ kind: "retrieving" })

    second.resolve({ status: "loaded", pillText: "from-b", detailText: "b" })
    await flushMicrotasks()
    expect(runtime.state).toEqual({
      kind: "loaded",
      pillText: "from-b",
      detailText: "b",
      lastSuccessAt: 1,
    })
  })

  it("starts a fresh retrieval for every session or model switch", async () => {
    const client = createFakeStatusClient(["provider-a"], async (input) => ({
      status: "loaded",
      pillText: input.providerID,
      detailText: input.providerID,
    }))
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler: new ManualScheduler(),
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
    })

    runtime.setTarget(target("session-a", "provider-a"))
    await flushMicrotasks()
    expect(runtime.state.kind).toBe("loaded")

    runtime.setTarget(target("session-b", "provider-a"))
    expect(runtime.state).toEqual({ kind: "retrieving" })
    await flushMicrotasks()
    expect(runtime.state.kind).toBe("loaded")
  })

  it("survives 100 rapid switches without retaining previous content", async () => {
    const client = createFakeStatusClient(["provider-a"], async (input) => ({
      status: "loaded",
      pillText: input.providerID,
      detailText: input.providerID,
    }))
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler: new ManualScheduler(),
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
    })

    for (let index = 0; index < 100; index += 1) {
      runtime.setTarget({
        sessionKey: `session-${index}`,
        providerID: `provider-${index}`,
        modelID: "model-a",
      })
    }

    await flushMicrotasks(10)
    expect(runtime.state).toEqual({
      kind: "loaded",
      pillText: "provider-99",
      detailText: "provider-99",
      lastSuccessAt: 1,
    })
  })

  it("disposes the current controller and hides on disposal", async () => {
    const scheduler = new ManualScheduler()
    const client = createFakeStatusClient(["provider-a"], async () => ({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    }))
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler,
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
    })

    runtime.setTarget(target("session-a", "provider-a"))
    await flushMicrotasks()
    expect(scheduler.active).toHaveLength(1)

    runtime.dispose()
    expect(runtime.state).toEqual({ kind: "hidden" })
    expect(scheduler.active).toHaveLength(0)
  })

  it("re-emits false when disposed mid-flight and drops the late controller callback", async () => {
    const pending = deferred<ProviderStatusResult>()
    const client = createFakeStatusClient(["provider-a"], async () => pending.promise)
    const inFlight: boolean[] = []
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler: new ManualScheduler(),
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
      onInFlightChange: (value) => inFlight.push(value),
    })

    runtime.setTarget(target("session-a", "provider-a"))
    expect(inFlight).toEqual([true])

    runtime.dispose()
    expect(inFlight).toEqual([true, false])

    pending.resolve({ status: "loaded", pillText: "late", detailText: "late" })
    await flushMicrotasks()
    expect(inFlight).toEqual([true, false])
  })
})

describe("SubscriptionRuntime manual refresh", () => {
  it("refresh is a no-op without an active target", () => {
    const client = createFakeStatusClient(["provider-a"], async () => ({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    }))
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler: new ManualScheduler(),
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
    })

    runtime.refresh()
    expect(client.calls).toHaveLength(0)
    expect(runtime.state).toEqual({ kind: "hidden" })
  })

  it("forwards refresh to the active controller once the current attempt settles", async () => {
    const pending = deferred<ProviderStatusResult>()
    let call = 0
    const client = createFakeStatusClient(["provider-a"], async () => {
      call += 1
      return call === 1
        ? pending.promise
        : { status: "loaded", pillText: "fresh", detailText: "fresh" }
    })
    const inFlight: boolean[] = []
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler: new ManualScheduler(),
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
      onInFlightChange: (value) => inFlight.push(value),
    })

    runtime.setTarget(target("session-a", "provider-a"))
    runtime.refresh()
    expect(client.calls).toHaveLength(1)
    expect(inFlight).toEqual([true])

    pending.resolve({ status: "loaded", pillText: "42% left", detailText: "detail" })
    await flushMicrotasks()
    expect(inFlight).toEqual([true, false])

    runtime.refresh()
    expect(client.calls).toHaveLength(2)
    expect(inFlight).toEqual([true, false, true])

    await flushMicrotasks()
    expect(inFlight).toEqual([true, false, true, false])
    expect(runtime.state).toEqual({
      kind: "loaded",
      pillText: "fresh",
      detailText: "fresh",
      lastSuccessAt: 1,
    })
  })

  it("re-emits false when the controller is replaced mid-flight and drops the stale callback", async () => {
    const first = deferred<ProviderStatusResult>()
    const second = deferred<ProviderStatusResult>()
    let call = 0
    const client = createFakeStatusClient(["provider-a", "provider-b"], async () => {
      call += 1
      return call === 1 ? first.promise : second.promise
    })
    const inFlight: boolean[] = []
    const runtime = new SubscriptionRuntime({
      client,
      clock: new ManualClock(1),
      scheduler: new ManualScheduler(),
      intervalSeconds: () => 180,
      onStateChange: () => undefined,
      onInFlightChange: (value) => inFlight.push(value),
    })

    runtime.setTarget(target("session-a", "provider-a"))
    expect(inFlight).toEqual([true])

    // The runtime re-emits false for the replaced mid-flight controller, then the new target's
    // initial attempt starts synchronously and reports true.
    runtime.setTarget(target("session-b", "provider-b"))
    expect(inFlight).toEqual([true, false, true])

    first.resolve({ status: "loaded", pillText: "from-a", detailText: "a" })
    await flushMicrotasks()
    expect(inFlight).toEqual([true, false, true])

    second.resolve({ status: "loaded", pillText: "from-b", detailText: "b" })
    await flushMicrotasks()
    expect(inFlight).toEqual([true, false, true, false])
    expect(runtime.state).toEqual({
      kind: "loaded",
      pillText: "from-b",
      detailText: "b",
      lastSuccessAt: 1,
    })
  })
})
