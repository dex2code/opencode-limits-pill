import type { DialogHandle } from "@opencode/plugin/gui"
import type { Accessor, JSX } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import type { ActiveTarget, SubscriptionState } from "../../../src/core/index.ts"
import {
  DialogLifecycle,
  type DialogLifecycleOptions,
  SubscriptionRuntime,
} from "../../../src/gui/setup.ts"
import {
  createFakeStatusClient,
  flushMicrotasks,
  ManualClock,
  ManualScheduler,
} from "../../helpers/fakes.ts"

const target: ActiveTarget = {
  sessionKey: "session-a",
  providerID: "provider-a",
  modelID: "model-a",
}

describe("interval changes while the dialog is open", () => {
  it("keeps the dialog open and reschedules the next cycle", async () => {
    let interval = 180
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
      intervalSeconds: () => interval,
      onStateChange: () => undefined,
    })

    runtime.setTarget(target)
    await flushMicrotasks()
    expect(runtime.state.kind).toBe("loaded")
    expect(scheduler.active[0]?.milliseconds).toBe(180_000)

    let closed: (() => void) | undefined
    let capturedState: Accessor<SubscriptionState> | undefined
    const handle: DialogHandle = { close: vi.fn(() => closed?.()) }
    const options: DialogLifecycleOptions = {
      open: (render) => {
        render(handle)
        return handle
      },
      render: (_dialog, stateAccessor, onClosed) => {
        capturedState = stateAccessor
        closed = onClosed
        return null as unknown as JSX.Element
      },
      focusAfterClose: vi.fn(),
      controls: {
        inFlight: () => false,
        refresh: () => undefined,
      },
    }
    const lifecycle = new DialogLifecycle(options, () => runtime.state)
    lifecycle.openCurrent()
    expect(lifecycle.isOpen).toBe(true)
    expect(capturedState?.()).toEqual(runtime.state)

    interval = 60
    runtime.reschedule()

    expect(scheduler.active[0]?.milliseconds).toBe(60_000)
    expect(lifecycle.isOpen).toBe(true)

    scheduler.runNext()
    await flushMicrotasks()
    lifecycle.sync(runtime.state)

    expect(runtime.state.kind).toBe("loaded")
    expect(lifecycle.isOpen).toBe(true)
    expect(handle.close).not.toHaveBeenCalled()
  })
})
