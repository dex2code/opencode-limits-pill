import {
  ComposerPill,
  type ComposerPillProps,
  type ComposerPillView,
  type DialogHandle,
  type MountedSession,
  type SessionScreen,
  SettingsPage,
} from "@opencode/plugin/gui"
import { fireEvent } from "@solidjs/testing-library"
import { createRoot, createSignal } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { projectPill } from "../../../src/gui/pill.ts"
import { type GuiContext, setup } from "../../../src/gui/setup.ts"
import type { StatusRpcClient } from "../../../src/gui/status-client.ts"
import { deferred, flushMicrotasks } from "../../helpers/fakes.ts"
import { fakeUi, translate } from "../../helpers/ui.tsx"

interface TestModel {
  readonly providerID: string
  readonly modelID: string
  readonly variant?: string
}

function createContext(overrides: Partial<StatusRpcClient> = {}) {
  const [sessionKey, setSessionKey] = createSignal<string | undefined>("session-a")
  const [model, setModel] = createSignal<TestModel | undefined>({
    providerID: "provider-a",
    modelID: "model-a",
  })
  const focus = vi.fn()

  const screen = {
    composer: {
      model,
      focus,
    },
  } as unknown as SessionScreen

  const rpc: StatusRpcClient = {
    async listProviders() {
      return { providerIDs: ["provider-a"] }
    },
    async fetchStatus() {
      return { status: "loaded", pillText: "42% left", detailText: "Hourly limit" }
    },
    ...overrides,
  }

  const contributions = new Map<unknown, unknown>()
  const rendered: unknown[] = []
  const open = vi.fn((render: (dialog: DialogHandle) => unknown) => {
    const view = render({ close: vi.fn() })
    rendered.push(view)
    return { close: vi.fn() } satisfies DialogHandle
  })
  const add = vi.fn((registry: unknown, item: unknown) => {
    contributions.set(registry, item)
    return () => contributions.delete(registry)
  })

  const context = {
    client: { rpc: () => rpc },
    sessions: {
      current: () => {
        const key = sessionKey()
        return key === undefined ? undefined : ({ key } as unknown as MountedSession)
      },
    },
    screen: {
      current: () => (sessionKey() === undefined ? undefined : screen),
    },
    stores: {
      settings: {
        value: { refreshIntervalSeconds: 180 },
        ready: () => true,
        update: () => undefined,
        set: () => undefined,
      },
    },
    dialogs: { open, active: () => false },
    add,
    t: translate,
    ui: fakeUi,
    signal: new AbortController().signal,
    options: {},
  } as unknown as GuiContext

  return { context, screen, setModel, setSessionKey, contributions, open, focus, rendered }
}

describe("window setup", () => {
  it("loads the catalog, shows the pill for the routed session, and hides it otherwise", async () => {
    const fake = createContext()
    let dispose: (() => void) | undefined
    createRoot((rootDispose) => {
      dispose = rootDispose
      setup(fake.context)
    })
    await flushMicrotasks(20)

    const contribution = fake.contributions.get(ComposerPill) as {
      show(input: ComposerPillProps): ComposerPillView | undefined
    }
    const routed = { key: "session-a" } as MountedSession
    const show = () => contribution.show({ session: routed, screen: fake.screen })

    expect(show()?.label).toBe("42% left")
    expect(show()?.title).toBe("Subscription status")

    show()?.run?.()
    expect(fake.open).toHaveBeenCalledTimes(1)

    fake.setModel(undefined)
    await flushMicrotasks(10)
    expect(show()).toBeUndefined()

    fake.setModel({ providerID: "unknown", modelID: "model-a" })
    await flushMicrotasks(10)
    expect(show()).toBeUndefined()

    fake.setModel({ providerID: "provider-a", modelID: "model-b" })
    await flushMicrotasks(10)
    expect(show()?.label).toBe("42% left")

    fake.setSessionKey(undefined)
    await flushMicrotasks(10)
    expect(show()).toBeUndefined()

    dispose?.()
  })

  it("stays hidden when the catalog load fails", async () => {
    const fake = createContext({
      async listProviders() {
        throw new Error("offline")
      },
    })
    let dispose: (() => void) | undefined
    createRoot((rootDispose) => {
      dispose = rootDispose
      setup(fake.context)
    })
    await flushMicrotasks(20)

    const contribution = fake.contributions.get(ComposerPill) as {
      show(input: ComposerPillProps): ComposerPillView | undefined
    }
    const routed = { key: "session-a" } as MountedSession

    expect(contribution.show({ session: routed, screen: fake.screen })).toBeUndefined()

    dispose?.()
  })

  it("registers the settings page and its searchable row", async () => {
    const fake = createContext()
    let dispose: (() => void) | undefined
    createRoot((rootDispose) => {
      dispose = rootDispose
      setup(fake.context)
    })
    await flushMicrotasks(10)

    const contribution = fake.contributions.get(SettingsPage) as {
      readonly title: string
      readonly entries?: readonly { readonly id: string; readonly title: string }[]
      render(input: { readonly target?: string }): unknown
    }

    expect(contribution.title).toBe("Subscription limits")
    expect(contribution.entries?.[0]?.id).toBe("refresh-interval")
    expect(contribution.entries?.[0]?.title).toBe("Refresh interval")
    expect(typeof contribution.render).toBe("function")

    dispose?.()
  })
})

describe("manual refresh journeys", () => {
  const routed = { key: "session-a" } as MountedSession

  function contextWithScript(handler: (attempt: number) => Promise<unknown>) {
    let attempt = 0
    const fake = createContext({
      async fetchStatus() {
        attempt += 1
        return handler(attempt)
      },
    })
    let dispose: (() => void) | undefined
    createRoot((rootDispose) => {
      dispose = rootDispose
      setup(fake.context)
    })
    const contribution = fake.contributions.get(ComposerPill) as {
      show(input: ComposerPillProps): ComposerPillView | undefined
    }
    const show = () => contribution.show({ session: routed, screen: fake.screen })
    const cleanup = () => {
      for (const view of fake.rendered) (view as HTMLElement).remove()
      dispose?.()
    }
    return { fake, show, cleanup }
  }

  function mountDialog(fake: ReturnType<typeof createContext>): HTMLElement {
    const dialog = fake.rendered.at(-1) as HTMLElement
    document.body.append(dialog)
    return dialog
  }

  function footerButton(dialog: HTMLElement, index: number): HTMLButtonElement {
    const button = dialog.querySelectorAll("footer button")[index]
    if (!(button instanceof HTMLButtonElement)) throw new Error("Missing footer button.")
    return button
  }

  it("recovers the failure pill through the details-view refresh control", async () => {
    const pending = deferred<unknown>()
    const { fake, show, cleanup } = contextWithScript(async (attempt) => {
      if (attempt === 1) return { status: "failed", error: { message: "provider offline" } }
      return pending.promise
    })
    try {
      await flushMicrotasks(20)
      expect(show()?.label).toBe("Failed to get data!")

      show()?.run?.()
      const dialog = mountDialog(fake)
      expect(dialog.textContent).toContain("provider offline")
      const buttons = [...dialog.querySelectorAll("footer button")]
      expect(buttons.map((button) => button.textContent)).toEqual(["Refresh", "Close"])

      fireEvent.click(footerButton(dialog, 0))
      await flushMicrotasks(5)
      const [refresh] = [...dialog.querySelectorAll("footer button")]
      expect(refresh?.textContent).toBe("Refreshing...")
      expect(refresh?.getAttribute("data-busy")).toBe("true")
      expect(dialog.textContent).toContain("provider offline")
      expect(show()?.label).toBe("Failed to get data!")

      pending.resolve({ status: "loaded", pillText: "48% left", detailText: "Hourly limit" })
      await flushMicrotasks(10)
      const view = show()
      expect(view?.label).toBe("48% left")
      expect(view?.icon).toBe("status")
      expect(view?.title).toBe("Subscription status")
      expect(view?.run).toBeTypeOf("function")
      expect(dialog.textContent).toContain("Hourly limit")
      expect(dialog.textContent).not.toContain("provider offline")
      const [settled] = [...dialog.querySelectorAll("footer button")]
      expect(settled?.textContent).toBe("Refresh")
      expect(settled?.getAttribute("data-busy")).toBe("false")
    } finally {
      cleanup()
    }
  })

  it("keeps the failure display with the latest error when the manual retry fails", async () => {
    const pending = deferred<unknown>()
    const { fake, show, cleanup } = contextWithScript(async (attempt) => {
      if (attempt === 1) return { status: "failed", error: { message: "provider offline" } }
      return pending.promise
    })
    try {
      await flushMicrotasks(20)
      show()?.run?.()
      const dialog = mountDialog(fake)

      fireEvent.click(footerButton(dialog, 0))
      pending.resolve({ status: "failed", error: { message: "still offline" } })
      await flushMicrotasks(10)

      expect(show()?.label).toBe("Failed to get data!")
      expect(dialog.textContent).toContain("still offline")
      const [refresh] = [...dialog.querySelectorAll("footer button")]
      expect(refresh?.textContent).toBe("Refresh")
      expect(refresh?.getAttribute("data-busy")).toBe("false")
    } finally {
      cleanup()
    }
  })

  it("starts exactly one attempt for rapid repeated activations", async () => {
    const pending = deferred<unknown>()
    let attempts = 0
    const { fake, show, cleanup } = contextWithScript(async () => {
      attempts += 1
      if (attempts === 1) return { status: "failed", error: { message: "provider offline" } }
      return pending.promise
    })
    try {
      await flushMicrotasks(20)
      show()?.run?.()
      const dialog = mountDialog(fake)

      const refresh = footerButton(dialog, 0)
      fireEvent.click(refresh)
      fireEvent.click(refresh)
      fireEvent.click(refresh)
      expect(attempts).toBe(2)

      pending.resolve({ status: "loaded", pillText: "48% left", detailText: "Hourly limit" })
      await flushMicrotasks(10)
      expect(show()?.label).toBe("48% left")
    } finally {
      cleanup()
    }
  })

  it("leaves the pill untouched while a manual refresh runs with the view closed", async () => {
    const pending = deferred<unknown>()
    const { fake, show, cleanup } = contextWithScript(async (attempt) => {
      if (attempt === 1) return { status: "failed", error: { message: "provider offline" } }
      return pending.promise
    })
    try {
      await flushMicrotasks(20)
      const before = show()

      show()?.run?.()
      const dialog = mountDialog(fake)
      fireEvent.click(footerButton(dialog, 0))
      await flushMicrotasks(5)

      fireEvent.click(footerButton(dialog, 1))
      const after = show()
      expect(after?.label).toBe(before?.label)
      expect(after?.icon).toBe(before?.icon)
      expect(after?.tone).toBe(before?.tone)
      expect(after?.title).toBe(before?.title)

      pending.resolve({ status: "loaded", pillText: "48% left", detailText: "Hourly limit" })
      await flushMicrotasks(10)
      expect(show()?.label).toBe("48% left")
    } finally {
      cleanup()
    }
  })

  it("recovers the stale pill through the details-view refresh control", async () => {
    const pending = deferred<unknown>()
    const { fake, show, cleanup } = contextWithScript(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "old data" }
      if (attempt === 2) return { status: "failed", error: { message: "provider offline" } }
      return pending.promise
    })
    try {
      await flushMicrotasks(20)
      expect(show()?.label).toBe("42% left")

      show()?.run?.()
      const dialog = mountDialog(fake)
      const refreshButton = () => footerButton(dialog, 0)

      // The first manual refresh fails and turns the display stale; the view stays open (FR-013).
      fireEvent.click(refreshButton())
      await flushMicrotasks(10)
      expect(show()?.title).toBe("Subscription status (stale)")
      expect(show()?.tone).toBe("warning")
      expect(dialog.textContent).toContain("old data")
      expect(dialog.textContent).toContain("provider offline")

      // The second manual refresh hangs; retained data stays visible and double clicks stay single.
      fireEvent.click(refreshButton())
      fireEvent.click(refreshButton())
      await flushMicrotasks(5)
      expect(dialog.textContent).toContain("old data")
      expect(refreshButton().textContent).toBe("Refreshing...")
      expect(refreshButton().getAttribute("data-busy")).toBe("true")

      pending.resolve({ status: "loaded", pillText: "64% left", detailText: "fresh data" })
      await flushMicrotasks(10)
      const view = show()
      expect(view?.label).toBe("64% left")
      expect(view?.title).toBe("Subscription status")
      expect(view?.tone).toBeUndefined()
      expect(dialog.textContent).toContain("fresh data")
      expect(dialog.textContent).not.toContain("provider offline")
    } finally {
      cleanup()
    }
  })

  it("retains the stale data with the latest error when the manual attempt fails", async () => {
    const pending = deferred<unknown>()
    const { fake, show, cleanup } = contextWithScript(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "old data" }
      if (attempt === 2) return { status: "failed", error: { message: "provider offline" } }
      return pending.promise
    })
    try {
      await flushMicrotasks(20)
      show()?.run?.()
      const dialog = mountDialog(fake)
      const refreshButton = () => footerButton(dialog, 0)

      // Reach the stale display through a failed manual refresh.
      fireEvent.click(refreshButton())
      await flushMicrotasks(10)
      expect(show()?.tone).toBe("warning")

      fireEvent.click(refreshButton())
      pending.resolve({ status: "failed", error: { message: "still offline" } })
      await flushMicrotasks(10)

      const view = show()
      expect(view?.label).toBe("42% left")
      expect(view?.title).toBe("Subscription status (stale)")
      expect(view?.tone).toBe("warning")
      expect(dialog.textContent).toContain("old data")
      expect(dialog.textContent).toContain("still offline")
      expect(dialog.textContent).toContain("Last successful update:")
      expect(dialog.textContent).not.toContain("provider offline")
    } finally {
      cleanup()
    }
  })

  it("updates healthy data in place through the details-view refresh control", async () => {
    const pending = deferred<unknown>()
    const { fake, show, cleanup } = contextWithScript(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "old data" }
      return pending.promise
    })
    try {
      await flushMicrotasks(20)
      expect(show()?.label).toBe("42% left")

      show()?.run?.()
      const dialog = mountDialog(fake)
      const refreshButton = () => footerButton(dialog, 0)

      fireEvent.click(refreshButton())
      await flushMicrotasks(5)
      expect(refreshButton().getAttribute("data-busy")).toBe("true")
      expect(show()?.label).toBe("42% left")
      expect(dialog.textContent).toContain("old data")

      pending.resolve({ status: "loaded", pillText: "64% left", detailText: "fresh data" })
      await flushMicrotasks(10)
      const view = show()
      expect(view?.label).toBe("64% left")
      expect(view?.title).toBe("Subscription status")
      expect(view?.tone).toBeUndefined()
      expect(dialog.textContent).toContain("fresh data")
    } finally {
      cleanup()
    }
  })

  it("shows the same stale display after a failed manual refresh as a failed scheduled refresh", async () => {
    const pending = deferred<unknown>()
    const { fake, show, cleanup } = contextWithScript(async (attempt) => {
      if (attempt === 1) return { status: "loaded", pillText: "42% left", detailText: "old data" }
      return pending.promise
    })
    try {
      await flushMicrotasks(20)
      show()?.run?.()
      const dialog = mountDialog(fake)
      fireEvent.click(footerButton(dialog, 0))
      pending.resolve({ status: "failed", error: { message: "provider offline" } })
      await flushMicrotasks(10)

      const view = show()
      expect(view?.label).toBe("42% left")
      expect(view?.title).toBe("Subscription status (stale)")
      expect(view?.icon).toBe("circle-exclamation")
      expect(view?.tone).toBe("warning")
      expect(dialog.textContent).toContain("old data")
      expect(dialog.textContent).toContain("provider offline")

      // The scheduled path applies the identical transition (FR-011), so its projection is
      // exactly what projectPill produces for the equivalent stale snapshot.
      const equivalent = projectPill(
        {
          kind: "stale",
          pillText: "42% left",
          detailText: "old data",
          error: { message: "provider offline" },
          lastSuccessAt: 1,
        },
        { t: translate, onOpen: () => undefined },
      )
      expect(view?.label).toBe(equivalent?.label)
      expect(view?.title).toBe(equivalent?.title)
      expect(view?.icon).toBe(equivalent?.icon)
      expect(view?.tone).toBe(equivalent?.tone)
    } finally {
      cleanup()
    }
  })
})
