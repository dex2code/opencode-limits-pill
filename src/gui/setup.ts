import {
  ComposerPill,
  createKeyed,
  type DialogHandle,
  type Plugin,
  SettingsPage,
  type SetupContext,
} from "@opencode/plugin/gui"
import {
  type Accessor,
  createComponent,
  createEffect,
  createSignal,
  type JSX,
  onCleanup,
} from "solid-js"
import {
  type ActiveTarget,
  type Clock,
  hiddenState,
  type IntervalReader,
  isDialogOpenable,
  type ProviderStatusClient,
  type Scheduler,
  SubscriptionController,
  type SubscriptionState,
  targetsEqual,
} from "../core/index.ts"
import { StatusRpc } from "../rpc.ts"
import type { definition } from "./definition.ts"
import { DetailsDialog } from "./dialog.tsx"
import { projectPill } from "./pill.ts"
import { SettingsView } from "./settings.tsx"
import { createRpcStatusClient, type StatusRpcClient } from "./status-client.ts"

/**
 * The narrow inputs used to derive the active target.
 */
export interface TargetDerivationSource {
  /** The routed session, or undefined when none is active. */
  readonly session: { readonly key: string } | undefined
  /** The routed screen, or undefined when none is active. */
  readonly screen:
    | {
        readonly composer: {
          model():
            | { readonly providerID: string; readonly modelID: string; readonly variant?: string }
            | undefined
        }
      }
    | undefined
  /** The provider IDs the current server supports. */
  readonly catalog: ReadonlySet<string>
}

/**
 * Derives the active target and hides unsupported providers before any fetch starts.
 */
export function deriveActiveTarget(source: TargetDerivationSource): ActiveTarget | undefined {
  const { session, screen } = source
  const model = screen?.composer.model()
  if (session === undefined || screen === undefined || model === undefined) return undefined
  if (!source.catalog.has(model.providerID)) return undefined

  return {
    sessionKey: session.key,
    providerID: model.providerID,
    modelID: model.modelID,
    ...(model.variant === undefined ? {} : { variant: model.variant }),
  }
}

/**
 * The injected dependencies of the testable subscription runtime.
 */
export interface SubscriptionRuntimeOptions {
  /** The RPC-backed status client. */
  readonly client: ProviderStatusClient
  /** Time source for `lastSuccessAt`. */
  readonly clock: Clock
  /** Timer source for the refresh schedule. */
  readonly scheduler: Scheduler
  /** Reads the current validated interval. */
  readonly intervalSeconds: IntervalReader
  /** Receives every state transition. */
  readonly onStateChange: (state: SubscriptionState) => void
  /** Receives the active controller's in-flight transitions; `false` is re-emitted on replacement. */
  readonly onInFlightChange?: (inFlight: boolean) => void
}

/**
 * Owns the one controller for the current target and exposes its state.
 *
 * A target change disposes the previous controller before the new one starts, so late
 * responses cannot update the new target.
 */
export class SubscriptionRuntime {
  readonly #options: SubscriptionRuntimeOptions
  #target: ActiveTarget | undefined
  #controller: SubscriptionController | undefined
  #state: SubscriptionState = hiddenState()
  #generation = 0
  #inFlight = false

  /**
   * @param options - The status client and scheduling ports.
   */
  constructor(options: SubscriptionRuntimeOptions) {
    this.#options = options
  }

  /**
   * The current state.
   */
  get state(): SubscriptionState {
    return this.#state
  }

  /**
   * The current target, if any.
   */
  get target(): ActiveTarget | undefined {
    return this.#target
  }

  /**
   * Switches to a new target, or hides everything for no target.
   */
  setTarget(next: ActiveTarget | undefined): void {
    if (targetsEqual(this.#target, next)) return

    this.#generation += 1
    const generation = this.#generation
    this.#controller?.dispose()
    this.#controller = undefined
    this.#target = next
    if (this.#inFlight) {
      this.#inFlight = false
      this.#options.onInFlightChange?.(false)
    }

    if (next === undefined) {
      this.#setState(hiddenState())
      return
    }

    const controller = new SubscriptionController({
      client: this.#options.client,
      target: next,
      clock: this.#options.clock,
      scheduler: this.#options.scheduler,
      intervalSeconds: this.#options.intervalSeconds,
      onStateChange: (state) => {
        if (generation !== this.#generation) return
        this.#setState(state)
      },
      onInFlightChange: (value) => {
        if (generation !== this.#generation) return
        this.#inFlight = value
        this.#options.onInFlightChange?.(value)
      },
    })

    this.#controller = controller
    controller.start()
  }

  /**
   * Forwards a user-triggered refresh to the active controller. A no-op without a target:
   * nothing is displayed, so no refresh control exists.
   */
  refresh(): void {
    this.#controller?.refresh()
  }

  /**
   * Applies a changed interval to the pending refresh schedule.
   */
  reschedule(): void {
    this.#controller?.reschedule()
  }

  /**
   * Disposes the controller and returns to hidden.
   */
  dispose(): void {
    this.#generation += 1
    this.#controller?.dispose()
    this.#controller = undefined
    this.#target = undefined
    if (this.#state.kind !== "hidden") this.#setState(hiddenState())
    if (this.#inFlight) {
      this.#inFlight = false
      this.#options.onInFlightChange?.(false)
    }
  }

  #setState(next: SubscriptionState): void {
    this.#state = next
    this.#options.onStateChange(next)
  }
}

/**
 * Restores focus to the previously focused pill element while the host still keeps it
 * connected. A hidden pill or a session change that remounts the pill is disconnected, so
 * focus moves to the prompt input instead.
 */
export function restoreFocus(
  previouslyFocused: HTMLElement | undefined,
  fallback: () => void,
): void {
  if (previouslyFocused?.isConnected === true) {
    previouslyFocused.focus()
    return
  }
  fallback()
}

/**
 * The live refresh controls handed to the rendered details dialog.
 */
export interface DialogRefreshControls {
  /** True while the active target's retrieval attempt is in flight. */
  readonly inFlight: Accessor<boolean>
  /** Triggers an immediate retrieval attempt (user click). */
  readonly refresh: () => void
}

/**
 * The injected dependencies of the dialog lifecycle.
 */
export interface DialogLifecycleOptions {
  /** Opens a host dialog and returns its handle. */
  readonly open: (render: (dialog: DialogHandle) => JSX.Element) => DialogHandle
  /** Renders the dialog content with the live state, refresh controls, and close cleanup. */
  readonly render: (
    dialog: DialogHandle,
    state: Accessor<SubscriptionState>,
    onClosed: () => void,
    controls: DialogRefreshControls,
  ) => JSX.Element
  /** Restores focus after a user-visible close. */
  readonly focusAfterClose: () => void
  /** The live refresh controls handed to the rendered dialog. */
  readonly controls: DialogRefreshControls
}

/**
 * Opens the details dialog only on demand and closes it when its state stops being openable.
 *
 * The rendered dialog owns the close cleanup, so host-initiated closes (Escape, outside click,
 * header control) restore focus through the same path as the footer button.
 */
export class DialogLifecycle {
  readonly #options: DialogLifecycleOptions
  readonly #state: Accessor<SubscriptionState>
  #handle: DialogHandle | undefined
  #generation = 0

  /**
   * @param options - The host opener, renderer, and focus restoration.
   * @param state - The live subscription state.
   */
  constructor(options: DialogLifecycleOptions, state: Accessor<SubscriptionState>) {
    this.#options = options
    this.#state = state
  }

  /**
   * Whether a dialog is currently open.
   */
  get isOpen(): boolean {
    return this.#handle !== undefined
  }

  /**
   * Opens the dialog for the current state when activation is allowed.
   */
  openCurrent(): void {
    if (this.#handle !== undefined || !isDialogOpenable(this.#state())) return

    const generation = ++this.#generation
    this.#handle = this.#options.open((dialog) =>
      this.#options.render(
        dialog,
        this.#state,
        () => this.#closed(generation),
        this.#options.controls,
      ),
    )
  }

  /**
   * Closes the dialog when the state becomes hidden or retrieving.
   */
  sync(next: SubscriptionState): void {
    if (this.#handle !== undefined && !isDialogOpenable(next)) this.#handle.close()
  }

  /**
   * Closes the dialog for plugin teardown without restoring focus.
   */
  dispose(): void {
    this.#generation += 1
    this.#handle?.close()
    this.#handle = undefined
  }

  #closed(generation: number): void {
    if (generation !== this.#generation) return
    this.#handle = undefined
    this.#options.focusAfterClose()
  }
}

/**
 * The window setup. It composes the RPC client, target controller, pill, dialog, and settings.
 */
export const setup: Plugin.Setup<typeof definition> = (ctx) => {
  const [catalog, setCatalog] = createSignal<ReadonlySet<string>>(new Set())
  const [state, setState] = createSignal<SubscriptionState>(hiddenState())
  const [inFlight, setInFlight] = createSignal(false)
  const translate = (key: string, params?: Record<string, string | number | boolean>) =>
    ctx.t(key, params)

  let statusSource: unknown = ctx.client
  let statusRpc: StatusRpcClient = ctx.client.rpc(StatusRpc)
  const [clientGeneration, setClientGeneration] = createSignal(0)
  const getStatusRpc = (): StatusRpcClient => {
    const source = ctx.client
    if (source !== statusSource) {
      statusSource = source
      statusRpc = source.rpc(StatusRpc)
      if (!ctx.signal.aborted) setClientGeneration((value) => value + 1)
    }
    return statusRpc
  }

  const statusClient = createRpcStatusClient(getStatusRpc)
  const refreshCatalog = () => {
    void statusClient
      .listProviders({ signal: ctx.signal })
      .then((providerIDs) => {
        if (!ctx.signal.aborted) setCatalog(providerIDs)
      })
      .catch(() => {
        if (!ctx.signal.aborted) setCatalog(new Set<string>())
      })
  }

  createEffect(() => {
    clientGeneration()
    refreshCatalog()
  })

  const clock: Clock = { now: () => Date.now() }
  const scheduler: Scheduler = {
    after(milliseconds, callback) {
      const timer = setTimeout(callback, milliseconds)
      return () => clearTimeout(timer)
    },
  }

  let previouslyFocused: HTMLElement | undefined
  const focusAfterClose = () => {
    if (ctx.signal.aborted) return
    const target = previouslyFocused
    previouslyFocused = undefined
    restoreFocus(target, () => ctx.screen.current()?.composer.focus())
  }

  const dialogs = new DialogLifecycle(
    {
      open: (render) => {
        previouslyFocused =
          typeof document !== "undefined" && document.activeElement instanceof HTMLElement
            ? document.activeElement
            : undefined
        return ctx.dialogs.open(render)
      },
      render: (dialog, stateAccessor, onClosed, controls) =>
        createComponent(DetailsDialog, {
          state: stateAccessor,
          t: translate,
          ui: ctx.ui,
          inFlight: controls.inFlight,
          onRefresh: controls.refresh,
          onClose: () => dialog.close(),
          onClosed,
        }),
      focusAfterClose,
      controls: {
        inFlight,
        refresh: () => runtime.refresh(),
      },
    },
    state,
  )

  const runtime = new SubscriptionRuntime({
    client: statusClient,
    clock,
    scheduler,
    intervalSeconds: () => ctx.stores.settings.value.refreshIntervalSeconds,
    onStateChange: (next) => {
      setState(next)
      dialogs.sync(next)
    },
    onInFlightChange: (value) => setInFlight(value),
  })

  const activeTarget = (): ActiveTarget | undefined =>
    deriveActiveTarget({
      session: ctx.sessions.current(),
      screen: ctx.screen.current(),
      catalog: catalog(),
    })

  createKeyed(activeTarget, (target) => runtime.setTarget(target), {
    equals: targetsEqual,
    otherwise: () => runtime.setTarget(undefined),
  })

  createEffect(() => {
    const interval = ctx.stores.settings.value.refreshIntervalSeconds
    if (Number.isFinite(interval)) runtime.reschedule()
  })

  ctx.add(ComposerPill, {
    id: "limits",
    show: (input) => {
      const target = activeTarget()
      if (target === undefined || input.session.key !== target.sessionKey) return undefined
      if (!catalog().has(target.providerID)) return undefined

      const model = input.screen.composer.model()
      if (
        model === undefined ||
        model.providerID !== target.providerID ||
        model.modelID !== target.modelID ||
        model.variant !== target.variant
      ) {
        return undefined
      }

      return projectPill(state(), {
        t: translate,
        onOpen: () => dialogs.openCurrent(),
      })
    },
  })

  ctx.add(SettingsPage, {
    id: "settings",
    get title() {
      return ctx.t("settings.title")
    },
    get entries() {
      return [
        {
          id: "refresh-interval",
          title: ctx.t("settings.refresh.title"),
          description: ctx.t("settings.refresh.description"),
        },
      ]
    },
    render: () =>
      createComponent(SettingsView, {
        value: () => ctx.stores.settings.value.refreshIntervalSeconds,
        onCommit: (seconds) => ctx.stores.settings.set({ refreshIntervalSeconds: seconds }),
        t: translate,
        ui: ctx.ui,
      }),
  })

  onCleanup(() => {
    dialogs.dispose()
    runtime.dispose()
  })
}

/**
 * Exposed for tests that need the declaration-aware context type.
 */
export type GuiContext = SetupContext<typeof definition>
