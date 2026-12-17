import {
  type ActiveTarget,
  type Clock,
  hiddenState,
  isDialogOpenable,
  type ProviderCatalog,
  type ProviderStatusClient,
  type Scheduler,
  SubscriptionController,
  type SubscriptionState,
  targetsEqual,
} from "../core/index"
import type { ComposerModelInfo, DialogPort, SessionModelInfo } from "./ports"

/** The session key used when a pill targets a draft composer without a routed session. */
const COMPOSER_SESSION_KEY = "__composer__"

/**
 * The raw session/composer input for target derivation.
 */
export interface TargetInput {
  readonly session: SessionModelInfo | null
  readonly composer: ComposerModelInfo | null
}

/**
 * Derives the active target from the routed session and visible composer model
 * (data-model.md §3 `ActiveTarget`).
 *
 * The composer model wins when one is visible (the pill sits above that composer);
 * otherwise the routed session's model applies. Providers outside the catalog produce no
 * target — the pill stays hidden and issues zero requests (spec FR-009).
 */
export function deriveTarget(
  input: TargetInput,
  catalog: ProviderCatalog,
): ActiveTarget | undefined {
  const sessionModel =
    input.session?.providerId !== undefined && input.session?.modelId !== undefined
      ? {
          providerId: input.session.providerId,
          modelId: input.session.modelId,
          ...(input.session.variant === undefined ? {} : { variant: input.session.variant }),
        }
      : undefined
  const model = input.composer ?? sessionModel
  if (model === undefined || !catalog.has(model.providerId)) return undefined
  const sessionKey = input.session?.id ?? COMPOSER_SESSION_KEY
  return model.variant === undefined
    ? { sessionKey, providerID: model.providerId, modelID: model.modelId }
    : { sessionKey, providerID: model.providerId, modelID: model.modelId, variant: model.variant }
}

/**
 * The window half's synchronous read model (data-model.md §4 `StatusSnapshot`).
 *
 * `revision` increments on every change and drives the dialog's memoized re-render.
 */
export interface StatusSnapshot {
  readonly revision: number
  readonly state: SubscriptionState
  readonly inFlight: boolean
  readonly target: ActiveTarget | undefined
}

/**
 * The injected dependencies of one window-half runtime.
 */
export interface RuntimeDependencies {
  /** The RPC-backed status client. */
  readonly client: ProviderStatusClient
  /** Time source for `lastSuccessAt`. */
  readonly clock: Clock
  /** Timer source for the refresh schedule. */
  readonly scheduler: Scheduler
  /** The validated interval, constant for this window session (research R7/R9). */
  readonly intervalSeconds: number
  /** The host dialog lifecycle port. */
  readonly dialog: DialogPort
  /** Called after every snapshot change (pill `Refresh()` + window redraw). */
  readonly onSnapshotChange?: (snapshot: StatusSnapshot) => void
}

/**
 * Owns one window's subscription runtime: the keyed controller per active target, the
 * snapshot the pill and dialog read synchronously, and single-flight scheduling
 * (spec FR-003–FR-005, FR-016).
 *
 * Every target change disposes the previous controller — in-flight requests abort, timers
 * cancel, and late outcomes are discarded (no snapshot reuse).
 */
export class SubscriptionRuntime {
  readonly #deps: RuntimeDependencies
  #catalog: ProviderCatalog = new Set()
  #controller: SubscriptionController | undefined
  #snapshot: StatusSnapshot = {
    revision: 0,
    state: hiddenState(),
    inFlight: false,
    target: undefined,
  }

  constructor(deps: RuntimeDependencies) {
    this.#deps = deps
  }

  /** The current snapshot. */
  get snapshot(): StatusSnapshot {
    return this.#snapshot
  }

  /** The provider catalog the target gate checks against. */
  get catalog(): ProviderCatalog {
    return this.#catalog
  }

  /**
   * Replaces the supported-provider catalog and re-evaluates target support: a target the
   * new catalog no longer supports is disposed and hidden (spec FR-009/FR-016).
   */
  setCatalog(catalog: ProviderCatalog): void {
    this.#catalog = catalog
    const current = this.#snapshot.target
    if (current !== undefined && !catalog.has(current.providerID)) {
      this.#controller?.dispose()
      this.#controller = undefined
      this.#publish({ state: hiddenState(), inFlight: false, target: undefined })
    }
  }

  /**
   * Applies a derived target: a change disposes the previous controller and starts a new
   * one; an unsupported or absent target hides the pill and stops all work.
   */
  setTarget(target: ActiveTarget | undefined): void {
    if (targetsEqual(this.#snapshot.target, target)) return
    this.#controller?.dispose()
    this.#controller = undefined
    if (target === undefined || !this.#catalog.has(target.providerID)) {
      this.#publish({ state: hiddenState(), inFlight: false, target })
      return
    }
    const controller = new SubscriptionController({
      client: this.#deps.client,
      target,
      clock: this.#deps.clock,
      scheduler: this.#deps.scheduler,
      intervalSeconds: () => this.#deps.intervalSeconds,
      onStateChange: (state) => {
        this.#publish({ state })
      },
      onInFlightChange: (inFlight) => {
        this.#publish({ inFlight })
      },
    })
    this.#controller = controller
    this.#publish({ target })
    controller.start()
  }

  /**
   * Requests a user-triggered retrieval; the controller enforces single-flight.
   */
  refresh(): void {
    this.#controller?.refresh()
  }

  /**
   * Opens the details dialog when the current state is openable (loaded/failed/stale);
   * a retrieving snapshot never opens (spec FR-004).
   */
  openDialog(): void {
    const state = this.#snapshot.state
    if (isDialogOpenable(state)) {
      this.#deps.dialog.open({ reason: state.kind })
    }
  }

  /**
   * Disposes the runtime: the controller aborts in-flight work and cancels timers.
   */
  dispose(): void {
    this.#controller?.dispose()
    this.#controller = undefined
  }

  #publish(change: Partial<Omit<StatusSnapshot, "revision">>): void {
    this.#snapshot = {
      revision: this.#snapshot.revision + 1,
      state: "state" in change ? (change.state as SubscriptionState) : this.#snapshot.state,
      inFlight: "inFlight" in change ? (change.inFlight as boolean) : this.#snapshot.inFlight,
      target:
        "target" in change ? (change.target as ActiveTarget | undefined) : this.#snapshot.target,
    }
    this.#deps.onSnapshotChange?.(this.#snapshot)
  }
}
