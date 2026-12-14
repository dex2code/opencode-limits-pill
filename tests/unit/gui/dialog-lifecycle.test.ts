import type { DialogHandle } from "@opencode/plugin/gui"
import type { Accessor, JSX } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import type { SubscriptionState } from "../../../src/core/index.ts"
import {
  DialogLifecycle,
  type DialogLifecycleOptions,
  restoreFocus,
} from "../../../src/gui/setup.ts"

function createHarness(initial: SubscriptionState) {
  let state = initial
  let capturedState: Accessor<SubscriptionState> | undefined
  let closed: (() => void) | undefined

  const handle: DialogHandle = {
    close: vi.fn(() => closed?.()),
  }
  const open = vi.fn((render: (dialog: DialogHandle) => JSX.Element) => {
    render(handle)
    return handle
  })
  const focusAfterClose = vi.fn()
  const options: DialogLifecycleOptions = {
    open,
    render: (_dialog, stateAccessor, onClosed) => {
      capturedState = stateAccessor
      closed = onClosed
      return null as unknown as JSX.Element
    },
    focusAfterClose,
  }
  const lifecycle = new DialogLifecycle(options, () => state)

  return {
    lifecycle,
    open,
    handle,
    focusAfterClose,
    getState: () => capturedState?.(),
    setState: (next: SubscriptionState) => {
      state = next
    },
  }
}

const loaded: SubscriptionState = {
  kind: "loaded",
  pillText: "42% left",
  detailText: "detail",
  lastSuccessAt: 1,
}

const failed: SubscriptionState = { kind: "failed", error: { message: "nope" } }
const stale: SubscriptionState = {
  kind: "stale",
  pillText: "42% left",
  detailText: "detail",
  error: { message: "timeout" },
  lastSuccessAt: 1,
}

describe("DialogLifecycle", () => {
  it.each([{ kind: "hidden" }, { kind: "retrieving" }] as SubscriptionState[])(
    "does not open for $kind",
    (state) => {
      const harness = createHarness(state)
      harness.lifecycle.openCurrent()

      expect(harness.open).not.toHaveBeenCalled()
      expect(harness.lifecycle.isOpen).toBe(false)
    },
  )

  it.each([loaded, failed, stale])("opens once for $kind", (state) => {
    const harness = createHarness(state)
    harness.lifecycle.openCurrent()
    harness.lifecycle.openCurrent()

    expect(harness.open).toHaveBeenCalledTimes(1)
    expect(harness.lifecycle.isOpen).toBe(true)
  })

  it("updates content while open without reopening", () => {
    const harness = createHarness(loaded)
    harness.lifecycle.openCurrent()
    const opened = harness.open.mock.calls[0]?.[0]
    expect(opened).toBeDefined()

    harness.setState(stale)
    harness.lifecycle.sync(stale)

    expect(harness.open).toHaveBeenCalledTimes(1)
    expect(harness.getState()).toEqual(stale)
  })

  it("closes and restores focus when the state becomes hidden or retrieving", () => {
    for (const next of [{ kind: "hidden" }, { kind: "retrieving" }] as SubscriptionState[]) {
      const harness = createHarness(loaded)
      harness.lifecycle.openCurrent()

      harness.lifecycle.sync(next)

      expect(harness.handle.close).toHaveBeenCalledTimes(1)
      expect(harness.lifecycle.isOpen).toBe(false)
      expect(harness.focusAfterClose).toHaveBeenCalledTimes(1)
    }
  })

  it("closes on disposal without restoring focus", () => {
    const harness = createHarness(loaded)
    harness.lifecycle.openCurrent()

    harness.lifecycle.dispose()

    expect(harness.handle.close).toHaveBeenCalledTimes(1)
    expect(harness.lifecycle.isOpen).toBe(false)
    expect(harness.focusAfterClose).not.toHaveBeenCalled()
  })

  it("focuses the still-connected pill and falls back to the prompt input otherwise", () => {
    const pill = document.createElement("button")
    document.body.append(pill)
    pill.focus()
    const fallback = vi.fn()

    restoreFocus(pill, fallback)
    expect(document.activeElement).toBe(pill)
    expect(fallback).not.toHaveBeenCalled()

    pill.remove()
    restoreFocus(pill, fallback)
    expect(fallback).toHaveBeenCalledTimes(1)
  })
})
