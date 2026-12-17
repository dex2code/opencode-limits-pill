import { describe, expect, it } from "vitest"
import type { ActiveTarget, ProviderStatusResult } from "../../../src/core/index"
import { hiddenState } from "../../../src/core/index"
import { deriveTarget, type StatusSnapshot, SubscriptionRuntime } from "../../../src/gui/target"
import { deferred, flushMicrotasks, ManualClock, ManualScheduler } from "../../helpers/fakes"
import { FakeDialogPort } from "../../helpers/gui-fakes"

function deepseekTarget(sessionKey = "session-a"): ActiveTarget {
  return { sessionKey, providerID: "deepseek", modelID: "deepseek-chat" }
}

/**
 * A runtime whose retrieval attempts settle through an explicit queue: `pending[n]` is the
 * n-th attempt's deferred result, in start order.
 */
function createRuntime(intervalSeconds = 180) {
  const dialog = new FakeDialogPort()
  const clock = new ManualClock(1000)
  const scheduler = new ManualScheduler()
  const snapshots: StatusSnapshot[] = []
  const pending: ReturnType<typeof deferred<ProviderStatusResult>>[] = []
  const runtime = new SubscriptionRuntime({
    client: {
      listProviders: async () => new Set(["deepseek"]),
      fetchStatus: async () => {
        const next = deferred<ProviderStatusResult>()
        pending.push(next)
        return next.promise
      },
    },
    clock,
    scheduler,
    intervalSeconds,
    dialog,
    onSnapshotChange: (snapshot) => {
      snapshots.push(snapshot)
    },
  })
  runtime.setCatalog(new Set(["deepseek"]))
  return { runtime, scheduler, dialog, snapshots, pending, clock }
}

describe("active target derivation", () => {
  const catalog = new Set(["deepseek"])

  it("prefers the visible composer model over the routed session's model", () => {
    expect(
      deriveTarget(
        {
          session: { id: "s1", providerId: "other-provider", modelId: "x" },
          composer: { providerId: "deepseek", modelId: "deepseek-chat" },
        },
        catalog,
      ),
    ).toEqual({
      sessionKey: "s1",
      providerID: "deepseek",
      modelID: "deepseek-chat",
    })
  })

  it("falls back to the routed session's model without a composer", () => {
    expect(
      deriveTarget(
        {
          session: { id: "s1", providerId: "deepseek", modelId: "deepseek-chat", variant: "high" },
          composer: null,
        },
        catalog,
      ),
    ).toEqual({
      sessionKey: "s1",
      providerID: "deepseek",
      modelID: "deepseek-chat",
      variant: "high",
    })
  })

  it("produces no target for a composer-only draft and for unsupported providers", () => {
    expect(deriveTarget({ session: null, composer: null }, catalog)).toBeUndefined()
    expect(
      deriveTarget(
        { session: { id: "s1", providerId: "other-provider", modelId: "x" }, composer: null },
        catalog,
      ),
    ).toBeUndefined()
  })
})

describe("subscription runtime", () => {
  it("hides unsupported providers and issues zero requests", () => {
    const { runtime, pending } = createRuntime()
    runtime.setTarget(
      deriveTarget(
        { session: { id: "s1", providerId: "other-provider", modelId: "m" }, composer: null },
        runtime.catalog,
      ),
    )
    expect(runtime.snapshot.state).toEqual(hiddenState())
    expect(runtime.snapshot.inFlight).toBe(false)
    expect(runtime.snapshot.target).toBeUndefined()
    expect(pending).toHaveLength(0)
  })

  it("retrieves immediately for a supported target and schedules the next refresh", async () => {
    const { runtime, scheduler, pending, snapshots } = createRuntime()
    runtime.setTarget(deepseekTarget())
    expect(runtime.snapshot.state).toMatchObject({ kind: "retrieving" })
    expect(runtime.snapshot.inFlight).toBe(true)

    expect(pending).toHaveLength(1)
    pending[0]?.resolve({ status: "loaded", pillText: "$110.00", detailText: "USD" })
    await flushMicrotasks()

    expect(runtime.snapshot.state).toMatchObject({ kind: "loaded", pillText: "$110.00" })
    expect(runtime.snapshot.inFlight).toBe(false)
    expect(scheduler.active).toHaveLength(1)
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)
    expect(snapshots.length).toBeGreaterThanOrEqual(3)
    expect(snapshots[0]?.revision).toBeLessThan(snapshots[snapshots.length - 1]?.revision ?? 0)
  })

  it("discards the late outcome of a disposed target and serves the new target", async () => {
    const { runtime, pending } = createRuntime()
    runtime.setTarget(deepseekTarget("session-a"))
    runtime.setTarget({
      sessionKey: "session-b",
      providerID: "deepseek",
      modelID: "deepseek-reasoner",
    })

    expect(pending).toHaveLength(2)
    pending[0]?.resolve({ status: "loaded", pillText: "STALE", detailText: "STALE" })
    await flushMicrotasks()
    expect(JSON.stringify(runtime.snapshot.state)).not.toContain("STALE")

    pending[1]?.resolve({ status: "loaded", pillText: "$75.50", detailText: "USD" })
    await flushMicrotasks()
    expect(runtime.snapshot.state).toMatchObject({
      kind: "loaded",
      pillText: "$75.50",
    })
    expect(runtime.snapshot.target).toMatchObject({ sessionKey: "session-b" })
  })

  it("keeps two windows independent", async () => {
    const first = createRuntime()
    const second = createRuntime()
    first.runtime.setTarget(deepseekTarget("session-a"))
    second.runtime.setTarget({
      sessionKey: "session-b",
      providerID: "deepseek",
      modelID: "deepseek-reasoner",
    })

    first.pending[0]?.resolve({ status: "loaded", pillText: "A", detailText: "A" })
    await flushMicrotasks()
    expect(first.runtime.snapshot.state).toMatchObject({ kind: "loaded", pillText: "A" })
    expect(second.runtime.snapshot.state).toMatchObject({ kind: "retrieving" })
    expect(second.pending).toHaveLength(1)
  })

  it("opens the dialog only in openable states", async () => {
    const { runtime, dialog, pending } = createRuntime()
    runtime.setTarget(deepseekTarget())
    runtime.openDialog()
    expect(dialog.opened).toEqual([])

    pending[0]?.resolve({
      status: "failed",
      error: { message: "DeepSeek is temporarily unavailable. Try again later." },
    })
    await flushMicrotasks()
    runtime.openDialog()
    expect(dialog.opened).toEqual(["failed"])
  })

  it("enforces single-flight and measures the next schedule from completion", async () => {
    const { runtime, scheduler, pending } = createRuntime()
    runtime.setTarget(deepseekTarget())
    runtime.refresh()
    expect(pending).toHaveLength(1)
    expect(scheduler.active).toHaveLength(0)

    pending[0]?.resolve({ status: "loaded", pillText: "$110.00", detailText: "USD" })
    await flushMicrotasks()
    expect(scheduler.active).toHaveLength(1)
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)

    runtime.refresh()
    expect(pending).toHaveLength(2)
    expect(scheduler.active).toHaveLength(0)
    runtime.refresh()
    expect(pending).toHaveLength(2)

    pending[1]?.resolve({ status: "loaded", pillText: "$110.00", detailText: "USD" })
    await flushMicrotasks()
    expect(scheduler.active).toHaveLength(1)
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)
  })

  it("retains stale data with the error after a failed refresh", async () => {
    const { runtime, pending } = createRuntime()
    runtime.setTarget(deepseekTarget())
    pending[0]?.resolve({ status: "loaded", pillText: "$110.00", detailText: "USD" })
    await flushMicrotasks()

    runtime.refresh()
    pending[1]?.resolve({
      status: "failed",
      error: { message: "DeepSeek is temporarily unavailable. Try again later." },
    })
    await flushMicrotasks()
    expect(runtime.snapshot.state).toMatchObject({
      kind: "stale",
      pillText: "$110.00",
      error: { message: "DeepSeek is temporarily unavailable. Try again later." },
    })
  })

  it("hides without error when the catalog no longer supports the target", () => {
    const { runtime } = createRuntime()
    runtime.setTarget(deepseekTarget())
    runtime.setCatalog(new Set<string>())
    expect(runtime.snapshot.state).toEqual(hiddenState())
    expect(runtime.snapshot.inFlight).toBe(false)
    expect(runtime.snapshot.target).toBeUndefined()
  })

  it("disposes the runtime cleanly", async () => {
    const { runtime, pending } = createRuntime()
    runtime.setTarget(deepseekTarget())
    runtime.dispose()
    // The late response settles after disposal; the runtime discards it and the in-flight
    // flag clears (cancellation stays invisible — spec FR-005).
    pending[0]?.resolve({ status: "loaded", pillText: "LATE", detailText: "LATE" })
    await flushMicrotasks()
    expect(runtime.snapshot.inFlight).toBe(false)
    runtime.refresh()
    expect(pending).toHaveLength(1)
  })

  it("schedules with the configured interval and normalizes an invalid one", async () => {
    const configured = createRuntime(90)
    configured.runtime.setTarget(deepseekTarget())
    configured.pending[0]?.resolve({ status: "loaded", pillText: "$110.00", detailText: "USD" })
    await flushMicrotasks()
    expect(configured.scheduler.active[0]?.milliseconds).toBe(90_000)

    const invalid = createRuntime(Number.NaN)
    invalid.runtime.setTarget(deepseekTarget())
    invalid.pending[0]?.resolve({ status: "loaded", pillText: "$110.00", detailText: "USD" })
    await flushMicrotasks()
    expect(invalid.scheduler.active[0]?.milliseconds).toBe(180_000)
  })
})
