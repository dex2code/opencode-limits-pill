import type { Ui } from "@opencode/plugin/gui"
import { type Component, onCleanup } from "solid-js"
import type { SubscriptionState } from "../core/index.ts"

/**
 * The props of the presentational details dialog.
 */
export interface DetailsDialogProps {
  /** The live subscription state. */
  readonly state: () => SubscriptionState
  /** Translates one copy key with optional placeholders. */
  readonly t: (key: string, params?: Record<string, string | number | boolean>) => string
  /** The host dialog and button components. */
  readonly ui: Pick<Ui, "Dialog" | "Button">
  /** Closes the host dialog. */
  readonly onClose: () => void
  /** Runs when the host removes the dialog content. */
  readonly onClosed: () => void
  /** Formats the stale state's last successful time. */
  readonly formatTime?: (epochMilliseconds: number) => string
  /** True while a retrieval attempt is in flight; makes the Refresh control busy. */
  readonly inFlight?: () => boolean
  /** Triggers an immediate retrieval attempt; the Refresh control renders only when present. */
  readonly onRefresh?: () => void
}

/**
 * Renders loaded details, first-failure errors, or stale details with the error reason and
 * last successful time. It never renders Markdown or HTML.
 */
export const DetailsDialog: Component<DetailsDialogProps> = (props) => {
  onCleanup(() => props.onClosed())

  const Dialog = props.ui.Dialog.bind(props.ui)
  const Button = props.ui.Button.bind(props.ui)
  const formatTime = (epochMilliseconds: number) =>
    (props.formatTime ?? ((value: number) => new Date(value).toLocaleString()))(epochMilliseconds)

  const title = () => {
    const state = props.state()
    switch (state.kind) {
      case "failed":
        return props.t("dialog.failed.title")
      case "stale":
        return state.detailTitle ?? props.t("dialog.stale.title")
      case "loaded":
        return state.detailTitle ?? props.t("dialog.loaded.title")
      default:
        return props.t("dialog.loaded.title")
    }
  }

  const body = () => {
    const state = props.state()
    switch (state.kind) {
      case "loaded":
        return state.detailText
      case "failed":
        return state.error.message.trim().length > 0
          ? state.error.message
          : props.t("dialog.fallback")
      case "stale": {
        const error =
          state.error.message.trim().length > 0 ? state.error.message : props.t("dialog.fallback")
        return `${state.detailText}\n\n${error}\n\n${props.t("dialog.stale.note", {
          time: formatTime(state.lastSuccessAt),
        })}`
      }
      default:
        return ""
    }
  }

  const inFlight = () => props.inFlight?.() === true

  return (
    <Dialog
      title={title()}
      footer={
        <>
          {props.onRefresh === undefined ? undefined : (
            <Button busy={inFlight()} onClick={() => props.onRefresh?.()}>
              {inFlight() ? props.t("dialog.refreshing") : props.t("dialog.refresh")}
            </Button>
          )}
          <Button autofocus onClick={props.onClose}>
            {props.t("dialog.close")}
          </Button>
        </>
      }
    >
      <div style={{ "white-space": "pre-wrap", "overflow-wrap": "anywhere" }}>{body()}</div>
    </Dialog>
  )
}
