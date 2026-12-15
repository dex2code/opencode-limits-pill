# GUI

The GUI part is a SolidJS plugin bundled into one CommonJS file at
`dist/gui-experimental.cjs` (Vite entry `src/gui/gui.tsx`). It watches the routed session's
selected model, shows the provider pill above the composer, opens the details dialog on
demand, and renders the refresh-interval settings page. It never imports provider
implementations, server code, or parses provider-specific values.

## Composition

- `gui.tsx` — default GUI entry; `Plugin.define({ ...definition, setup })`. The host
  assigns the plugin id `opencode-limits-pill` from the server part.
- `definition.ts` — declares global `Store.global` settings schema
  `{ refreshIntervalSeconds: number }` with default `180`, and registers the English
  translation table `en.ts`. The global store is loaded before setup runs.
- `setup.ts` — composes the RPC client, provider catalog, active-target derivation,
  `SubscriptionRuntime`, `DialogLifecycle`, `ComposerPill`, and `SettingsPage`. Cleanup
  disposes the dialog lifecycle and runtime.

## Active target and pill visibility

`deriveActiveTarget({ session, screen, catalog })` returns a target only when:

- a routed session exists;
- a routed screen with a composer exists;
- the composer reports a selected model (`providerID`, `modelID`, optional `variant`);
- the provider catalog from `listProviders` contains the model's `providerID`.

Otherwise there is no target: no pill is shown, no controller starts, and no status request
or refresh timer is scheduled.

The target identity includes `sessionKey`, `providerID`, `modelID`, and `variant`. A change
to any of them replaces the target: the previous controller is disposed (aborting the
request and cancelling the refresh timer), state returns to `retrieving` for the new
target, and late responses from the old target cannot update the new one. No snapshot is
shared across targets, sessions, models, or providers.

`ComposerPill` is registered with id `limits`. Its `show` callback verifies the host input
session and model still match the active target and a loaded catalog before projecting
the current state.

## Runtime and refresh

`SubscriptionRuntime` owns exactly one `SubscriptionController` at a time and exposes the
current state through `onStateChange` and the in-flight flag through `onInFlightChange`
(re-emitting `false` when the controller is replaced or disposed). `setTarget` handles
target switches and hiding; `refresh()` forwards a user-triggered retrieval to the active
controller; `reschedule()` forwards interval changes to the active controller;
`dispose()` tears down the controller and hides.

`createRpcStatusClient(getRpc)` adapts the shared `StatusRpc` contract to
`ProviderStatusClient`:

- The provider catalog is cached per RPC client object, so a server/client replacement
  invalidates it naturally. Malformed `listProviders` output throws, and setup catches it
  to use an empty catalog (hiding the pill).
- `fetchStatus` decodes every response with `decodeProviderStatusResult`; malformed output
  or transport failures become `genericFailureResult()`.
- Caller aborts are rethrown so the controller discards them instead of showing a failure.

The setup effect tracks `ctx.client` changes, refreshes the catalog, and recreates the RPC
client handle. The settings effect calls `runtime.reschedule()` whenever the stored interval
is finite. A settings change applies without restarting the app.

## State-to-pill projection

`projectPill(state, { t, onOpen })` maps `SubscriptionState` to the host
`ComposerPillView`:

| State        | Label                              | Icon                 | Tone      | Title                           | `run`                            |
| ------------ | ---------------------------------- | -------------------- | --------- | ------------------------------- | -------------------------------- |
| `hidden`     | `undefined` (no pill)              | —                    | —         | —                               | —                                |
| `retrieving` | `Retrieving data...`               | `status`             | default   | `Retrieving subscription data`  | absent (activation does nothing) |
| `loaded`     | `state.pillText`                   | `status`             | default   | `Subscription status`           | `onOpen`                         |
| `failed`     | `Failed to get data!`              | `circle-x`           | `danger`  | `Subscription data unavailable` | `onOpen`                         |
| `stale`      | `state.pillText` (last successful) | `circle-exclamation` | `warning` | `Subscription status (stale)`   | `onOpen`                         |

Pill text remains a single line; the host truncates long labels.

## Details dialog

`dialog.tsx` renders plain text (`white-space: pre-wrap`, `overflow-wrap: anywhere`) with
no Markdown or HTML:

| State    | Title                                                     | Body                                                                                                                      |
| -------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `loaded` | adapter `detailTitle`, else `Subscription status`         | `detailText`                                                                                                              |
| `failed` | `Subscription data unavailable`                           | error message, or `Subscription data could not be retrieved.` when empty/whitespace                                       |
| `stale`  | adapter `detailTitle`, else `Subscription status (stale)` | `detailText`, then error message (or fallback), then `Last successful update: <localized time>`, separated by blank lines |

The footer has an autofocus `Close` button and, when the state is openable, a `Refresh`
control before it. `Refresh` starts an immediate retrieval (see `DialogRefreshControls`):
while an attempt is in flight it turns busy (`Refreshing...`, not clickable), the dialog
stays open with its content frozen, and the pill keeps its previous appearance until the
outcome arrives. `DialogLifecycle`:

- opens only for openable states (`loaded`, `failed`, `stale`); never during `retrieving`
  or `hidden`;
- keeps the open dialog synchronized with live state so refreshes for the same target
  update the body without closing;
- closes automatically when state becomes hidden or retrieving (target change, switch to
  unsupported provider, teardown);
- captures the previously focused element when opened and, after a user-visible close
  (Close, Escape, outside click, host close), restores focus to the pill if it is still
  connected, otherwise calls `ctx.screen.current()?.composer.focus()` for the prompt input;
- teardown closes the dialog without restoring focus.

## Settings page

`settings.tsx` renders one settings page titled **Subscription limits** with one row,
**Refresh interval**:

- description `Seconds between status refreshes (30–3600).`;
- input label `Refresh interval in seconds`;
- validation uses `parseRefreshInterval`: trimmed plain whole numbers in 30–3600;
- valid drafts commit through `ctx.stores.settings.set({ refreshIntervalSeconds })` on
  submit and focus-out;
- invalid drafts show an inline `role="alert"` message
  `Enter a whole number from 30 to 3600.` and never overwrite the stored value;
- the draft resynchronizes from the stored value and clears its error when the value
  changes.

The stored interval persists via the global plugin store. OpenCode Desktop 2.5.1 retains
this plugin-scoped store on `opencode2 plugin remove`, so reinstalling keeps the saved
interval (or starts at 180 when none was saved).

## English copy

All visible copy is fixed English in `i18n/en.ts`: pill labels/titles, dialog
titles/Close button/Refresh controls (`Refresh`, `Refreshing...`)/stale note/fallback,
settings page titles/description/label/validation error.
