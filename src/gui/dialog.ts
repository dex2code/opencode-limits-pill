import {
  GENERIC_FAILURE_MESSAGE,
  isDialogOpenable,
  type OpenableSubscriptionState,
} from "../core/index"
import { i18n } from "./i18n/en"
import type { StatusSnapshot } from "./target"

/**
 * The dialog's action ports, wired at the composition root.
 */
export interface DetailsActions {
  /** Starts a user-triggered retrieval (single-flight; spec FR-005). */
  readonly refresh: () => void
  /** Closes the dialog through the host's dialog lifecycle. */
  readonly close: () => void
  /** Formats a `lastSuccessAt` timestamp; defaults to the system locale. */
  readonly formatLastUpdate?: ((milliseconds: number) => string) | undefined
}

/**
 * Renders the details dialog body inside the host's dialog frame.
 *
 * The body is rebuilt only when the snapshot revision changes (`View.Memo`), so an open
 * dialog updates in place on refresh without closing (spec FR-004).
 */
export function renderDetails(
  ui: UiLibrary,
  view: View,
  snapshot: StatusSnapshot,
  actions: DetailsActions,
): UiNode {
  return view.Memo(`details-${snapshot.revision}`, snapshot.revision, () =>
    buildBody(ui, snapshot, actions),
  ) as UiNode
}

function buildBody(ui: UiLibrary, snapshot: StatusSnapshot, actions: DetailsActions): UiNode {
  const state = snapshot.state
  if (!isDialogOpenable(state)) {
    // Not reachable through normal interaction: the dialog only opens for openable states.
    return ui.col({ pad: 16 }, [ui.text(i18n.pill.retrieving)])
  }

  const refreshButton = ui.button({
    text: snapshot.inFlight ? i18n.dialog.refreshing : i18n.dialog.refresh,
    disabled: snapshot.inFlight,
    loading: snapshot.inFlight,
    onPress: () => {
      actions.refresh()
    },
  })
  const closeButton = ui.button({
    text: i18n.dialog.close,
    onPress: () => {
      actions.close()
    },
  })

  return ui.col({ grow: 1 }, [
    ui.dialogHeader({ title: headerFor(state) }),
    ui.col(
      { pad: 16, gap: 4 },
      bodyFor(state, actions)
        .split("\n")
        .map((line) => ui.text(line, { wrap: true })),
    ),
    ui.row({ pad: 12, gap: 8, justify: "end" }, [refreshButton, closeButton]),
  ])
}

function headerFor(state: OpenableSubscriptionState): string {
  switch (state.kind) {
    case "loaded":
      return state.detailTitle === undefined ? i18n.dialog.loadedFallbackTitle : state.detailTitle
    case "failed":
      return i18n.dialog.failedTitle
    case "stale":
      return state.detailTitle === undefined ? i18n.dialog.staleFallbackTitle : state.detailTitle
  }
}

function bodyFor(state: OpenableSubscriptionState, actions: DetailsActions): string {
  switch (state.kind) {
    case "loaded":
      return state.detailText
    case "failed":
      return safeMessage(state.error.message)
    case "stale": {
      const format = actions.formatLastUpdate ?? defaultFormatLastUpdate
      return [
        state.detailText,
        safeMessage(state.error.message),
        i18n.dialog.lastUpdateTemplate.replace("{1}", format(state.lastSuccessAt)),
      ].join("\n\n")
    }
  }
}

function safeMessage(message: string): string {
  const trimmed = message.trim()
  return trimmed.length > 0 ? trimmed : GENERIC_FAILURE_MESSAGE
}

function defaultFormatLastUpdate(milliseconds: number): string {
  return new Date(milliseconds).toLocaleString()
}
