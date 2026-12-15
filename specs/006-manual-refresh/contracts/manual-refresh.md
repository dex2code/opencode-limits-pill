# Contract: Manual Refresh of Subscription Data

Feature: `/specs/006-manual-refresh/spec.md` · Date: 2026-12-15

Public-contract delta for the manual refresh feature. Everything not listed here stays
in force unchanged: `SubscriptionState` kinds and transitions, `ActiveTarget`,
`ProviderStatusClient`/`StatusRpc`, adapters, server composition, settings, and the
pill projection contract (the pill is deliberately untouched — spec FR-014).
Traceability: spec FR-001–FR-014, SC-001–SC-005; design decisions in
[research.md](../research.md), state/flag model in
[data-model.md](../data-model.md).

## 1. Core — `SubscriptionController` (`src/core/subscription-controller.ts`)

```ts
interface SubscriptionControllerOptions {
  // …existing members unchanged…
  /** Receives in-flight transitions of the retrieval attempt. */
  readonly onInFlightChange?: (inFlight: boolean) => void
}

class SubscriptionController {
  // …existing members unchanged…

  /** True while exactly one retrieval attempt (any origin) is in flight. */
  get inFlight(): boolean

  /**
   * Starts an immediate retrieval attempt (user-triggered refresh).
   *
   * No-op when the controller was not started, is disposed, or an attempt is already
   * in flight — concurrent attempts are impossible. Cancels the pending scheduled
   * refresh; the next scheduled refresh is measured from this attempt's completion.
   */
  refresh(): void
}
```

Invariants:

- **I-1** (FR-004, SC-003): at most one attempt per target in flight; `refresh()` during
  an in-flight attempt changes nothing.
- **I-2** (FR-005): `refresh()` never emits a state change at start; the state changes
  only when the attempt settles.
- **I-3** (FR-009): after any attempt settles in a started, non-disposed controller, the
  pending schedule exists again, measured from settle time. `unsupported` outcomes stop
  scheduling (existing rule).
- **I-4** (FR-011): outcomes go through the same `applyFetchSuccess`/`applyFetchFailure`
  transitions as scheduled refreshes; no origin-specific handling exists.
- **I-5**: `onInFlightChange` fires `true` at attempt start and `false` exactly once at
  settle, in that order, for every attempt origin.

## 2. Core — `SubscriptionRuntime` (`src/gui/setup.ts`)

```ts
interface SubscriptionRuntimeOptions {
  // …existing members unchanged…
  /** Receives the active controller's in-flight transitions; `false` on replacement. */
  readonly onInFlightChange?: (inFlight: boolean) => void
}

class SubscriptionRuntime {
  // …existing members unchanged…

  /** Forwards a user-triggered refresh to the active controller; no-op without one. */
  refresh(): void
}
```

Invariants:

- **I-6** (FR-008): callbacks from a replaced controller are dropped by the existing
  generation guard; the runtime re-emits `false` when the controller is replaced or
  disposed, so the GUI flag can never describe a foreign target's attempt.
- **I-7** (FR-010): `refresh()` without an active target does nothing.

## 3. GUI — details view controls (`DialogLifecycle.render` / `DetailsDialog`)

```ts
/** The live controls the dialog needs for the refresh action. */
interface DialogRefreshControls {
  /** True while the active target's retrieval attempt is in flight. */
  readonly inFlight: Accessor<boolean>
  /** Triggers an immediate retrieval attempt (user click). */
  readonly refresh: () => void
}

// DialogLifecycleOptions.render — signature extended, behavior otherwise unchanged:
type Render = (
  dialog: DialogHandle,
  state: Accessor<SubscriptionState>,
  onClosed: () => void,
  controls: DialogRefreshControls,
) => JSX.Element

interface DetailsDialogProps {
  // …existing props unchanged…
  /** True while a retrieval attempt is in flight; disables the Refresh control. */
  readonly inFlight?: () => boolean
  /** Triggers an immediate retrieval attempt; the control renders only when present. */
  readonly onRefresh?: () => void
}
```

Invariants:

- **I-8** (FR-013): the dialog is not closed, re-opened, or re-rendered with placeholder
  content while `inFlight` is true — the state remains openable throughout the attempt,
  so `DialogLifecycle.sync` has no close transition to fire; the body text is frozen
  because the state is frozen.
- **I-9** (FR-002, FR-012): the Refresh control renders in `loaded`, `failed`, and
  `stale` — the only states in which the dialog can be open.
- **I-10**: the Refresh control is disabled (visible, not clickable) while `inFlight`;
  its label switches `Refresh` → `Refreshing...`. `Close` keeps autofocus.

## 4. Copy (`src/gui/i18n/en.ts`)

| Key | Value |
|-----|-------|
| `dialog.refresh` | `Refresh` |
| `dialog.refreshing` | `Refreshing...` |

Fixed English copy per the existing i18n convention; no new keys elsewhere.

## 5. Explicit non-changes

- `src/gui/pill.ts` — `projectPill` signature and all projections unchanged (FR-014;
  the pill never learns about the flag).
- `src/rpc.ts`, `src/server/*`, `src/providers/*` — unchanged (research R8).
- Settings, store schema, refresh-interval semantics — unchanged (spec Assumptions).
- No new runtime dependencies.

## 6. Test mapping

| Contract clause | Suite |
|-----------------|-------|
| §1 refresh transitions `failed`/`stale`/`loaded` × success/failure (I-2, I-4) | `tests/unit/core/subscription-controller.test.ts` (new cases) |
| §1 single-attempt guard, schedule cancel + restart from completion (I-1, I-3) | `tests/unit/core/subscription-controller.test.ts` (extends existing in-flight/schedule cases) |
| §1 in-flight flag edges (I-5), dispose during manual refresh, `unsupported` (R6) | `tests/unit/core/subscription-controller.test.ts` |
| §2 forwarding, generation guard, re-emit `false` on replacement (I-6, I-7) | `tests/unit/gui/setup.test.ts` |
| §3 render controls, dialog stays open with frozen body (I-8, I-9) | `tests/unit/gui/dialog-lifecycle.test.ts`, `tests/ui/dialog.test.tsx` |
| §3 button disabled + label switch + close-focus retention (I-10) | `tests/ui/dialog.test.tsx` |
| §3/§5 wiring and untouched pill projection (FR-014) | `tests/unit/gui/setup-integration.test.ts`, `tests/unit/gui/pill.test.ts` (unchanged expectations must pass as-is) |
