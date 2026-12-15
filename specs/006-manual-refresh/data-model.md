# Data Model: Manual Refresh of Subscription Data

Feature: `/specs/006-manual-refresh/spec.md` · Date: 2026-12-15

Delta over the existing model: the `SubscriptionState` kinds, `ActiveTarget`,
`ProviderStatusResult`, `ErrorDetail`, adapter payloads, and RPC wire shapes are all
**unchanged**. This feature adds one observable fact (the in-flight attempt flag), one
user-initiated action (the refresh request), and one UI surface element (the footer
refresh control). No persistence, no new settings, no new provider data.

## 1. Unchanged models

- **`SubscriptionState`** (`src/core/subscription-state.ts`): `hidden`, `retrieving`,
  `loaded`, `failed`, `stale` — kinds, fields, and transition functions
  (`applyFetchSuccess`, `applyFetchFailure`) unchanged. The state never changes while a
  manual attempt is in flight (research R1); transitions happen only when the attempt
  settles.
- **`ActiveTarget`** (`sessionKey`, `providerID`, `modelID`, `variant?`) — unchanged;
  identity and late-outcome protection semantics unchanged (FR-008 via
  `setTarget`/dispose/generation guard).
- **`ProviderStatusResult`** (`loaded` | `failed` | `unsupported`) and the wire
  contract (`StatusRpc.fetchStatus`) — unchanged (research R8).

## 2. New observable: the in-flight attempt flag

One boolean per active controller, owned by `SubscriptionController`, forwarded by
`SubscriptionRuntime`, consumed by the details view only.

```text
InFlightFlag {
  value:      boolean  // true while exactly one retrieval attempt is running
  scope:      per SubscriptionController (per active target)
  origins:    initial retrieval | scheduled refresh | user-triggered refresh (R3)
  transitions: false → true when an attempt starts
               true → false exactly once, when the attempt settles (success,
                      failure, unsupported, abort, or disposal cleanup)
}
```

Rules (traceability: FR-004, FR-008):

- At most one attempt runs at a time per target; a `refresh()` while `inFlight` is
  silently ignored (no queueing, no second request).
- After a controller is replaced or disposed, no further flag updates from it reach the
  GUI (generation guard) — the runtime re-emits `false` on replacement.
- The flag is **not** persisted, not part of any store, and never derived from the
  state.

## 3. New action: refresh request

```text
RefreshRequest {
  trigger:    user click on the details-view Refresh control (FR-003)
  path:       DetailsDialog.onRefresh → SubscriptionRuntime.refresh()
              → SubscriptionController.refresh() → #fetch()   (R8: same RPC)
  preconditions:  controller started, not disposed, no attempt in flight (FR-004)
  effects on start:  cancels the pending scheduled refresh; inFlight → true
                     state and displayed content unchanged (FR-005, FR-013)
  effects on settle: inFlight → false; exactly one outcome applied (§4);
                     next scheduled refresh measured from completion (FR-009, R4)
}
```

`runtime.refresh()` with no active controller is a no-op (FR-010: nothing displayed →
no control, and the dialog cannot be open in `hidden`/`retrieving`).

## 4. Outcome mapping (manual attempt = scheduled attempt rules, FR-011)

The existing transition functions already implement every cell; the manual origin adds
no new transition logic.

| Start state | Attempt succeeds | Attempt fails |
|-------------|------------------|---------------|
| `failed` (no data ever) | `loaded` — fresh data, new `lastSuccessAt`, failure indication gone (FR-006) | `failed` — error replaced by the latest attempt's error (FR-007) |
| `stale` (retained data) | `loaded` — fresh data, new `lastSuccessAt`, stale/error indications removed (FR-006) | `stale` — retained data kept, error replaced by the latest attempt's error (FR-007) |
| `loaded` (healthy data) | `loaded` — fresh data, new `lastSuccessAt` | `stale` — previously loaded data retained + failure indication (FR-007) |
| any, result `unsupported` | — | `hidden` — scheduling stops, details view closes (R6) |

Display during the in-flight window: the state, the pill projection, and the open
dialog body are all frozen (FR-005, FR-013, FR-014); the only visual change is the
footer control's busy indication.

## 5. UI projection deltas

### Details view footer (`src/gui/dialog.tsx`)

```text
Footer {
  [Refresh]  shown in every openable state (loaded | failed | stale)   (FR-002, FR-012)
             disabled while InFlightFlag.value === true                (FR-004)
             label: "Refreshing..." while in flight, "Refresh" otherwise (R7)
  [Close]    unchanged; keeps autofocus (R7)
}
Body      unchanged while in flight (FR-013) — data/error text frozen
Title     unchanged while in flight
```

### Pill (`src/gui/pill.tsx`) — unchanged

`projectPill` receives only the state, never the flag; all five projections are
byte-identical to today (FR-014, FR-010: `hidden` still yields no pill and no control).

## 6. Copy additions (`src/gui/i18n/en.ts`)

| Key | Value | Used in |
|-----|-------|---------|
| `dialog.refresh` | `Refresh` | footer button, idle |
| `dialog.refreshing` | `Refreshing...` | footer button, in flight |

No other copy changes; the stale note, failure fallback, pill labels, and settings copy
stay as they are.

## 7. Validation rules recap (from requirements)

- Control exists ⇔ state is openable (FR-001, FR-002, FR-010, FR-012).
- One attempt in flight per target at any moment (FR-004, SC-003).
- Content frozen during the attempt; outcome applied immediately on settle (FR-005,
  FR-006, FR-007, FR-013, FR-014).
- Outcome discarded after a target change (FR-008 — existing dispose/generation paths).
- Schedule restarts from completion (FR-009).
