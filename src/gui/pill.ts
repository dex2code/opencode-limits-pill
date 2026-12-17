import type { SubscriptionState } from "../core/index"
import { i18n } from "./i18n/en"

/** The app icon shown while retrieving and for loaded states. */
const PILL_ICON_STATUS = "status"
/** The app icon shown for the failed state. */
const PILL_ICON_FAILED = "circle-x"
/** The app icon shown for the stale state. */
const PILL_ICON_STALE = "circle-exclamation"

/**
 * The pill view projected from one subscription state (data-model.md §5).
 *
 * `openable` is true exactly when activating the pill may open the details dialog —
 * loaded, failed, and stale; a retrieving pill does nothing on activation.
 */
export interface PillView {
  readonly label: string
  readonly icon: string
  readonly tone?: "success" | "warning" | "danger" | "accent"
  readonly openable: boolean
}

/**
 * Projects a subscription state onto the composer pill.
 *
 * A hidden state shows no pill at all. Labels are one-line safe strings from the adapter
 * or the fixed English fallbacks (spec FR-003).
 */
export function projectPill(state: SubscriptionState): PillView | undefined {
  switch (state.kind) {
    case "hidden":
      return undefined
    case "retrieving":
      return { label: i18n.pill.retrieving, icon: PILL_ICON_STATUS, openable: false }
    case "loaded":
      return { label: state.pillText, icon: PILL_ICON_STATUS, openable: true }
    case "failed":
      return {
        label: i18n.pill.failed,
        icon: PILL_ICON_FAILED,
        tone: "danger",
        openable: true,
      }
    case "stale":
      return {
        label: state.pillText,
        icon: PILL_ICON_STALE,
        tone: "warning",
        openable: true,
      }
  }
}
