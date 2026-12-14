import type { ComposerPillView } from "@opencode/plugin/gui"
import type { SubscriptionState } from "../core/index.ts"

/**
 * Copy and activation needed to project one subscription state.
 */
export interface PillProjectionOptions {
  /** Translates one copy key. */
  readonly t: (key: string) => string
  /** Opens the details dialog for an openable state. */
  readonly onOpen: () => void
}

/**
 * Maps a subscription state to the host's composer pill view.
 *
 * `retrieving` intentionally has no `run`: activation does nothing in that state.
 */
export function projectPill(
  state: SubscriptionState,
  options: PillProjectionOptions,
): ComposerPillView | undefined {
  switch (state.kind) {
    case "hidden":
      return undefined
    case "retrieving":
      return {
        label: options.t("pill.retrieving"),
        icon: "status",
        title: options.t("pill.retrieving.title"),
      }
    case "loaded":
      return {
        label: state.pillText,
        icon: "status",
        title: options.t("pill.loaded.title"),
        run: options.onOpen,
      }
    case "failed":
      return {
        label: options.t("pill.failed"),
        icon: "circle-x",
        tone: "danger",
        title: options.t("pill.failed.title"),
        run: options.onOpen,
      }
    case "stale":
      return {
        label: state.pillText,
        icon: "circle-exclamation",
        tone: "warning",
        title: options.t("pill.stale.title"),
        run: options.onOpen,
      }
  }
}
