# Phase 1 Data Model: Provider-Aware Subscription Limits Pill

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Date**: 2026-12-13

## Ownership and boundaries

| Layer | Owns | Must not own |
|-------|------|--------------|
| `src/core` | Provider adapter contract, registry rules, subscription state machine, scheduling decisions via injected `Clock`/`Scheduler`/`IntervalReader` ports, settings validation, shared DTOs | Concrete timers, Solid, Electron, OpenCode SDK, network |
| `src/server` | Adapter registry instance, status service, RPC handlers | GUI, Solid, composer state |
| `src/providers/<id>` | Provider-specific normalization and future API calls | GUI, RPC transport, settings UI |
| `src/gui` | Composer pill, dialog, settings page, active-target controller binding, RPC status client | Provider-specific parsing, direct provider API calls |
| `src/rpc` | Wire contract shared by server and GUI | Implementation details |

## Provider adapter contract

```ts
interface ProviderAdapter {
  readonly providerID: string
  fetchStatus(input: { signal: AbortSignal }): Promise<ProviderStatusPayload>
}

interface ProviderStatusPayload {
  readonly pillText: string
  readonly detailText: string
}

interface ErrorDetail {
  readonly message: string
  readonly code?: string
}
```

Rules:

- `providerID` is the exact provider identifier from the active model.
- `pillText` is non-empty, single-line plain text; `detailText` is non-empty plain text.
  Both are already normalized by the adapter and must not contain HTML or markup that the
  UI would execute.
- The adapter MUST honor `signal`. A canceled request rejects with an abort error; the
  status service propagates cancellation and never turns it into a user-visible failure.
- Provider-specific errors are mapped to `ErrorDetail` by the adapter or by the status
  service's generic failure message. Stack traces and secrets never cross the RPC boundary.
- One adapter per provider ID. A duplicate registration is rejected; the existing
  adapter remains active.

## Server-side status result

```ts
type ProviderStatusResult =
  | { readonly status: "loaded"; readonly pillText: string; readonly detailText: string }
  | { readonly status: "failed"; readonly error: ErrorDetail }
  | { readonly status: "unsupported" }
```

- `loaded`: the adapter returned non-empty `detailText` and non-empty, single-line
  `pillText`.
- `failed`: the adapter threw, returned empty/invalid text, or produced a non-abort
  failure. The server returns a human-readable `message` and optional `code`.
- `unsupported`: no adapter is registered for the requested provider ID. The GUI hides
  the pill for this result.
- Transport failures are RPC rejections, not `failed` results. The GUI maps them to a
  generic failure state when it had a supported target.

## Provider registry and catalog

| Entity | Fields | Rules |
|--------|--------|-------|
| `ProviderRegistry` | `Map<providerID, ProviderAdapter>` | At most one adapter per ID; duplicate registration rejects; lookup returns `undefined` for unknown providers. |
| `ProviderCatalog` | `ReadonlySet<providerID>` | GUI-side cache of `listProviders`; refreshed for the current server connection; not subscription data. |

The production catalog is empty because no production adapters ship in this stage. The
test fixture server registers one test adapter, so the fixture catalog contains its
provider ID.

## Active target

```ts
interface ActiveTarget {
  readonly sessionKey: string   // MountedSession.key: unique across servers
  readonly providerID: string
  readonly modelID: string
  readonly variant?: string
}
```

- `sessionKey` changes when the routed session changes.
- `providerID` and `modelID` change when the selected model changes.
- `variant` is not used for adapter selection; it is part of the identity so a variant
  change can be treated as a model change if the host reports it.
- A target change discards the previous controller and its snapshot. No cross-target
  cache is allowed.

## Subscription state machine

```ts
type SubscriptionState =
  | { readonly kind: "hidden" }
  | { readonly kind: "retrieving" }
  | { readonly kind: "loaded"; readonly pillText: string; readonly detailText: string; readonly lastSuccessAt: number }
  | { readonly kind: "failed"; readonly error: ErrorDetail }
  | { readonly kind: "stale"; readonly pillText: string; readonly detailText: string; readonly error: ErrorDetail; readonly lastSuccessAt: number }
```

`hidden` is derived by the GUI when there is no active target or the provider is not in
the catalog. The controller itself starts in `retrieving` for a supported target.

### Transitions

| From | Event | To | Notes |
|------|-------|----|-------|
| `hidden` | Supported target selected | `retrieving` | A new controller is created; old controller is disposed. |
| `retrieving` | Fetch succeeds with valid text | `loaded` | `lastSuccessAt` set to `now`. |
| `retrieving` | First fetch fails | `failed` | Error detail retained; automatic retries continue. |
| `loaded` | Periodic fetch succeeds | `loaded` | Text and `lastSuccessAt` replaced. |
| `loaded` | Periodic fetch fails | `stale` | Last text retained; `lastSuccessAt` retained; new error detail stored. |
| `failed` | Retry fails | `failed` | Error detail updated to the latest failure. |
| `failed` | Retry succeeds | `loaded` | Error cleared; text and timestamp set. |
| `stale` | Retry fails | `stale` | Error detail updated to the latest failure. |
| `stale` | Retry succeeds | `loaded` | Stale state cleared; text and timestamp replaced. |
| Any | Target changes | Old state discarded; new controller `retrieving` or `hidden` | No previous provider content may remain visible. |
| Any | Target becomes unsupported/absent | `hidden` | Timers, requests, and dialog close. |

### Refresh scheduling

- The first fetch starts immediately when a supported target becomes active.
- After the fetch settles, the next fetch is scheduled after
  `refreshIntervalSeconds`; intervals are measured from completion to start.
- At most one fetch is in flight per controller.
- A target change aborts the in-flight request; a late result must not update the new
  controller.
- A periodic refresh does not replace `loaded` or `stale` content with `retrieving`; the
  current content stays visible until the refresh settles.

The controller receives narrow scheduling and interval ports from `gui/setup`:

- `Clock { now(): number }` — current time in epoch milliseconds.
- `Scheduler { after(milliseconds: number, callback: () => void): () => void }` — runs
  the callback once and returns a cancellation function.
- `IntervalReader { (): number }` — returns the validated interval in seconds.

## Settings

```ts
interface RefreshSettings {
  readonly refreshIntervalSeconds: number // integer, 30..3600, default 180
}
```

Validation:

- Accept only whole seconds in the inclusive range 30–3600.
- Reject non-numeric, empty, fractional, negative, and out-of-range values.
- The settings page keeps the previous stored value on rejection and shows an error.
- The controller normalizes an invalid stored value to 180 before scheduling.

Persistence:

- `Store.global` under the plugin namespace, key `settings`; loaded before GUI setup.
- Subscription snapshots are never persisted.
- OpenCode Desktop 2.5.1 retains the global store on `opencode2 plugin remove`; a
  reinstall therefore starts with the saved interval (or 180 when no value exists), and
  updates and restarts preserve it (research D9). Removal still leaves no runtime pill,
  dialog, or refresh.

## GUI projections

| State | Pill | Dialog |
|-------|------|--------|
| `hidden` | `undefined` | Closed |
| `retrieving` | Label `Retrieving data...`; no `run`/`menu`; click does nothing | Must not open |
| `loaded` | Adapter `pillText`; `run` opens details | Adapter `detailText`; close control/Escape/outside click |
| `failed` | Label `Failed to get data!`; danger icon/tone; `run` opens error details | Error message or fixed fallback `Subscription data could not be retrieved.`; close control/Escape/outside click |
| `stale` | Adapter `pillText`; warning icon/tone; accessible title marks stale; `run` opens stale details | Adapter `detailText` + error reason + stale note with the last successful time; close control/Escape/outside click |

The dialog is opened with `ctx.dialogs.open` and `ctx.ui.Dialog`; the host owns the frame
and Escape/outside-click dismissal. The dialog's Close button uses `autofocus`; on every
close path, focus moves to the visible pill for the current target while its element is
still mounted. When the pill is hidden or a session change remounts the session screen so
the opening pill element is gone, the plugin calls
`ctx.screen.current()?.composer.focus()`. The plugin closes the dialog on target change
and on controller disposal.

Long pill text is truncated in one line. The pill keeps the host's single-line height, and
the composer bounding box (width, height, and position) is identical to the no-pill
baseline; the dialog wraps or scrolls.

## RPC data model

| Method | Input | Output |
|--------|-------|--------|
| `listProviders` | `{}` | `{ providerIDs: string[] }` |
| `fetchStatus` | `{ providerID: string }` | `ProviderStatusResult` |

The wire schema is defined in [contracts/status-rpc.md](./contracts/status-rpc.md).
`ProviderStatusResult` and `ErrorDetail` are canonical here; the RPC contract aliases
them and MUST NOT redeclare parallel DTOs. JSON Schema output is `unknown` in TypeScript;
the GUI applies a runtime decoder and rejects malformed responses as a generic failure.
