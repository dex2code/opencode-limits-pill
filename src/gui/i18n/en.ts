/**
 * The window half's fixed English strings.
 *
 * Byte-identical to the current release (spec FR-003/FR-004/FR-008, SC-006); the README
 * provider and state tables are the canonical baseline.
 */
export const i18n = {
  pill: {
    retrieving: "Retrieving data...",
    failed: "Failed to get data!",
  },
  dialog: {
    loadedFallbackTitle: "Subscription status",
    failedTitle: "Subscription data unavailable",
    staleFallbackTitle: "Subscription status (stale)",
    lastUpdateTemplate: "Last successful update: {1}",
    refresh: "Refresh",
    refreshing: "Refreshing...",
    close: "Close",
  },
} as const
