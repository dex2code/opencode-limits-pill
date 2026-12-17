# Data Model: OpenCode Desktop 2.6.0 Compatibility

Feature: `/specs/007-opencode-2.6.0-compat/spec.md` · Date: 2026-12-17

The feature introduces no new domain data. Every entity below is either (a) a declaration
the 2.6.0 host consumes, (b) a renamed home for the one persisted setting, or (c) an
in-memory projection that already exists in `src/core`, re-hosted in the Psychoscript
window half. Provider adapters, validation rules, and failure mappings are unchanged
(spec FR-008) and are documented in `src/providers/README.md` and
[specs/002–004](../); they are not repeated here.

## 1. PluginManifest (new — `dist/gui/plugin.toml`)

The host's Psychoscript manifest (schema: `@opencode/plugin/gui-experimental/
plugin.schema.json`, contract 1.21). Validation rules are the schema's.

| Field | Value / rule | Notes |
|---|---|---|
| `id` | `opencode-limits-pill` | `^[a-z][a-z0-9-]{0,63}$`; prefixes command and contract ids; must equal the server half's `Plugin.define` id |
| `name` | `Subscription Limits` | display name |
| `version` | package semver (0.6.0) | `^\d+\.\d+\.\d+…$`; kept in sync with `package.json` |
| `contract` | `"1.21"` | the host contract this window half targets |
| `description` | one sentence | settings/about surface |
| `entry` | `gui/init.js` | the window half's module (emitted from `src/gui/init.ts`); the emitted plugin folder also carries `core/` for the reused core modules |
| `app` | omitted | no app half (research R2) |
| `os` | omitted | all platforms |
| `channels` | omitted | all channels |
| `capabilities` | `[]` (omitted) | default-deny; no privileged host capabilities requested (research R12) |
| `stores` | none declared | the interval is an opencode.json(c) option, not a host store (research R7) |
| `settings_search` | none declared | no settings page exists (research R7) |
| `license` | `MIT` | SPDX |

Lifecycle: the host loads the manifest directory via the `./gui-experimental` package
export; a `plugin.toml` there selects `{format: "psychoscript"}` (research R3).

## 2. Configured refresh interval (plugin option, not persisted)

The one user-adjustable value; owned by the user as a plugin option in opencode.json(c)
and read through the host — the plugin persists nothing (Clarifications 2026-12-17,
research R7).

- **Source / key**: plugin option `refreshIntervalSeconds` in opencode.json(c), read via
  `ctx.options` once at window start.
- **Domain**: whole seconds, 30–3600 inclusive; default 180.
- **Rules** (unchanged, `src/core/settings` validation): decimals, signs, empty values, and
  out-of-range numbers silently normalize to 180; no error is shown anywhere (there is no
  settings UI); an interval change applies from the next app start (spec FR-005/FR-006).
- **Survivability**: user-owned configuration survives desktop-app upgrades and plugin
  updates by construction; customizations stored by the 0.5.x release in the host store are
  not read (FR-007, documented).
- **Consumer**: the scheduler reads the normalized value once at composition (research R9).

## 3. ActiveTarget (in-memory, window half)

Unchanged concept from 2.5.1 (`createKeyed`), new source (research R8).

- **Fields**: `sessionId`, `providerId`, `modelId` (routed session's
  `Session.providerId`/`modelId`, composer's `Composer.Model()` where visible).
- **Rules**: a target exists only while the routed session's provider matches a built-in
  adapter (exact provider id); otherwise no target → pill hidden, zero requests, no timers
  (spec FR-009). Any target change disposes the previous one: in-flight requests abort,
  timers cancel, late responses are ignored, no snapshot reuse.

## 4. StatusSnapshot (in-memory, window half)

Replaces the 2.5.1 reactive GUI store as the synchronous read model behind `show` and the
dialog render (research R5).

- **Fields**: `catalog: string[]` (supported provider ids from `listProviders`, cached),
  `state: SubscriptionState` (below), `inFlight: boolean` (busy indication for the Refresh
  control only — never changes displayed content, per feature 006).
- **Invalidation**: rebuilt by the controller's outcomes; the pill contribution is
  `Refresh()`-ed after every change; the open dialog re-renders in place.

## 5. SubscriptionState (unchanged — `src/core/subscription-state`)

The state machine and its transitions are untouched; see `src/core/README.md`. Visible
kinds and their 2.6.0 projections:

| State | Pill (via `ComposerPillView`) | Dialog body |
|---|---|---|
| hidden | `show` returns nothing | n/a |
| retrieving | `Retrieving data...` + status icon; activation does nothing | n/a (never opens while retrieving) |
| loaded | adapter `pillText` | adapter title + `detailText` |
| failed | `Failed to get data!`, `circle-x`, danger tone | `Subscription data unavailable` + safe error message |
| stale | last `pillText`, `circle-exclamation`, warning tone | adapter title or `Subscription status (stale)` + last `detailText` + error reason + `Last successful update: <time>` |

Transitions (unchanged): immediate retrieval on activation → periodic per interval,
single-flight; success → loaded / failure → failed (no prior data) or stale (retained data);
manual refresh freezes content and applies scheduled-refresh transitions on settle
([specs/006-manual-refresh/spec.md](../006-manual-refresh/spec.md)).

## 6. RpcStatusResponse (unchanged — `src/rpc.ts`, `src/core` decoders)

`StatusRpc` id `opencode-limits-pill`; methods `listProviders` → `{providerIDs: string[]}`
and `fetchStatus {providerID}` → `{status: "loaded"|"failed"|"unsupported", pillText?,
detailText?, detailTitle?, error?: {message, code?}}`. Transport on 2.6.0:
`ServerService.RpcAsync(rpcId, method, input)` → `POST /api/rpc/<rpcId>/<method>`
(research R4). Full contract: [contracts/status-rpc.md](./contracts/status-rpc.md).

## 7. DialogData (in-memory, open-time parameters)

`DialogService.Open("details", data)` payload: `{ reason: "loaded" | "failed" | "stale" }`
plus nothing else — the dialog render reads the live `StatusSnapshot`, so content updates
in place without reopening. `onDismiss` (Esc / outside click / Close) clears the open-dialog
marker; the Refresh control's busy state comes from `StatusSnapshot.inFlight`.

## Entity relationships

```text
PluginManifest ──declares──▶ (no stores; interval comes from ctx.options)
WindowContext(setup) ──reads──▶ ConfiguredInterval (ctx.options) ──keys──▶ SubscriptionController (core)
WindowContext(setup) ──creates──▶ ActiveTarget ──keys──▶ SubscriptionController (core)
SubscriptionController ──writes──▶ StatusSnapshot ──projected──▶ pill / dialog
StatusSnapshot ◀──StatusRpc──▶ server half (fetchStatus / listProviders)
```
