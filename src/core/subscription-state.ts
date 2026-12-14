import type { ErrorDetail } from "./errors.ts"
import type { ProviderStatusPayload } from "./provider-adapter.ts"

/**
 * The complete pill state machine.
 *
 * `hidden` is derived by the GUI when no supported target is active. The controller starts in
 * `retrieving` for every supported target.
 */
export type SubscriptionState =
  | { readonly kind: "hidden" }
  | { readonly kind: "retrieving" }
  | {
      readonly kind: "loaded"
      readonly pillText: string
      readonly detailText: string
      readonly detailTitle?: string
      readonly lastSuccessAt: number
    }
  | { readonly kind: "failed"; readonly error: ErrorDetail }
  | {
      readonly kind: "stale"
      readonly pillText: string
      readonly detailText: string
      readonly detailTitle?: string
      readonly error: ErrorDetail
      readonly lastSuccessAt: number
    }

/**
 * A state whose details dialog can be opened.
 */
export type OpenableSubscriptionState = Extract<
  SubscriptionState,
  { readonly kind: "loaded" | "failed" | "stale" }
>

/**
 * The initial hidden state.
 */
export function hiddenState(): SubscriptionState {
  return { kind: "hidden" }
}

/**
 * The initial state for a supported target.
 */
export function retrievingState(): SubscriptionState {
  return { kind: "retrieving" }
}

/**
 * Whether the details dialog may be opened for this state.
 */
export function isDialogOpenable(state: SubscriptionState): state is OpenableSubscriptionState {
  return state.kind === "loaded" || state.kind === "failed" || state.kind === "stale"
}

/**
 * Applies a successful retrieval.
 *
 * A hidden state stays hidden: the GUI must not reveal a snapshot for an inactive target.
 * An adapter-supplied detail title is carried into the loaded state.
 */
export function applyFetchSuccess(
  state: SubscriptionState,
  payload: ProviderStatusPayload,
  lastSuccessAt: number,
): SubscriptionState {
  if (state.kind === "hidden") return state
  const { pillText, detailText } = payload
  if (payload.detailTitle === undefined)
    return { kind: "loaded", pillText, detailText, lastSuccessAt }
  return { kind: "loaded", pillText, detailText, detailTitle: payload.detailTitle, lastSuccessAt }
}

/**
 * Applies a failed retrieval.
 *
 * After a successful snapshot, the last text, title, and time are retained and the state
 * becomes stale. A first or repeated failure keeps the failed presentation.
 */
export function applyFetchFailure(state: SubscriptionState, error: ErrorDetail): SubscriptionState {
  if (state.kind === "hidden") return state
  if (state.kind === "loaded" || state.kind === "stale") {
    const { pillText, detailText } = state
    if (state.detailTitle === undefined) {
      return { kind: "stale", pillText, detailText, error, lastSuccessAt: state.lastSuccessAt }
    }
    return {
      kind: "stale",
      pillText,
      detailText,
      detailTitle: state.detailTitle,
      error,
      lastSuccessAt: state.lastSuccessAt,
    }
  }
  return { kind: "failed", error }
}
