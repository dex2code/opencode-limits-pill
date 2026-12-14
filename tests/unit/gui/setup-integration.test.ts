import {
  ComposerPill,
  type ComposerPillProps,
  type ComposerPillView,
  type DialogHandle,
  type MountedSession,
  type SessionScreen,
  SettingsPage,
} from "@opencode/plugin/gui"
import { createRoot, createSignal } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { type GuiContext, setup } from "../../../src/gui/setup.ts"
import type { StatusRpcClient } from "../../../src/gui/status-client.ts"
import { flushMicrotasks } from "../../helpers/fakes.ts"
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
  const open = vi.fn((render: (dialog: DialogHandle) => unknown) => {
    render({ close: vi.fn() })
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

  return { context, screen, setModel, setSessionKey, contributions, open, focus }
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
