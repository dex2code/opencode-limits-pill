# Research: OpenCode Desktop 2.6.0 Compatibility

Feature: `/specs/007-opencode-2.6.0-compat/spec.md` · Date: 2026-12-17

Phase 0 output for `/speckit.plan`. Every platform unknown was resolved by inspecting the
published `@opencode/plugin@2.6.0` package (npm tarball, unpacked and read directly:
`package.json`, `dist/host.d.ts`, `dist/promise/plugin.d.ts`, `dist/rpc.d.ts`,
`gui-experimental/plugin.schema.json`, `gui-experimental/opencode.d.ts`,
`gui-experimental/tsconfig.json`) and the release notes
(https://opencode.ai/changelog/v2.6.0). No NEEDS CLARIFICATION remains. `src/core`,
`src/server`, `src/providers` were verified compatible by reading the 2.6.0 type
declarations against the 2.5.1 API inventory of this repository.

## R1. Server half: keep the Promise plugin, bump the pinned dependency

**Decision**: `src/server`, `src/core`, `src/providers`, `src/rpc.ts` carry over unchanged;
`@opencode/plugin` moves 2.5.1 → 2.6.0 in `dependencies`. The `effect` and `solid-js` peer
dependencies are dropped (`effect` stays a devDependency for type resolution only).

**Rationale**: the 2.6.0 changelog states `server` and `tui` entrypoints keep working, and
the package's own `dist/promise/plugin.d.ts` confirms the exact surface this repo uses:
`Plugin.define(plugin)`, `Context.rpc` (`RpcDomain.register(definition, handlers)`),
`Context.provider` (`ProviderDomain`), `Context.integration` (`IntegrationDomain`). The
credential chain (`provider.get` → `integrationID` → `connection.active` →
`connection.resolve`) is untouched. `effect 4.1.0` is now a direct dependency of
`@opencode/plugin`, and `solid-js` moved to an *optional* peer — neither needs to be a peer
of this package anymore.

**Alternatives considered**: re-hosting retrieval in a Psychoscript app half — rejected:
duplicates secrets handling outside the audited server half and rewrites working adapters
for no behavioral gain (spec FR-008 freezes provider behavior).

## R2. Window half: Psychoscript, manifest + `init.js`, window half only

**Decision**: replace `src/gui` (SolidJS) with a Psychoscript plugin: `plugin.toml`
manifest + plain-JS `init.js` exporting `plugin.defineWindow(setup)`. No app half.

**Rationale**: the changelog replaces the Electron/SolidJS GUI runtime with Rune/Psychoscript
("existing GUI plugins will need an update"); `Host.Entrypoints.gui` is
`{format: "psychoscript", manifest} | {format: "legacy-cjs", file}`, and legacy bundles load
with a host warning — which FR-002 forbids. The window half alone has everything needed
(`AddComposerPill`, `AddDialog` + `Dialog` service, `AddSettingsPage`, `Store`, `Sessions`,
`Composer`, `Server`, `task`); the app half's extras (network `Http`, `Process`, `Askpass`)
are exactly what must stay in the server half (FR-010).

**Alternatives considered**: legacy-cjs bundle kept as-is — rejected (warning + runtime that
no longer exists); app half for RPC-proxying — rejected (window half can call server RPC
directly, R4).

## R3. GUI entrypoint delivery from an npm package

**Decision**: the manifest folder is published at `dist/gui/` (`plugin.toml`, `init.js`,
i18n module) and exposed through the existing export: `"./gui-experimental": "./dist/gui"`.

**Rationale**: `dist/host.d.ts` documents resolution: the `./gui-experimental` entrypoint is
"a Psychoscript `plugin.toml` manifest … or `plugin.toml` in a local directory"; a `.cjs`/
`.js` target is legacy. Pointing the export at the manifest directory selects the psychoscript
format with no extra configuration. `files` already publishes `dist`.

**Alternatives considered**: renaming the export — rejected: `./gui-experimental` is the
name the host resolves; keeping it avoids any discovery ambiguity. Shipping JS at repo root —
rejected: `pack:check` guard and repo layout keep build output under `dist/`.

## R4. Window ↔ server bridge: `ServerService.RpcAsync` over the unchanged `StatusRpc`

**Decision**: the window half calls `ctx.GetService("Server").RpcAsync("opencode-limits-pill",
"listProviders" | "fetchStatus", input)`. The RPC id and payloads are unchanged
(`src/rpc.ts`).

**Rationale**: `opencode.d.ts` documents `RpcAsync(rpcId, method, input, options)` as
"Calls a server plugin RPC method (`POST /api/rpc/<rpcId>/<method>`)" — the server half's
`ctx.rpc.register(StatusRpc, …)` with `Rpc.define({ id: "opencode-limits-pill", … })`
publishes exactly that endpoint. Transport, decoders, and failure mapping stay in place.

**Alternatives considered**: re-declaring the RPC in the GUI package — rejected: duplicates
the contract (drift risk); direct provider HTTP from the window half — rejected: FR-010
(secrets) and FR-008 (frozen request behavior) both live in the server half.

Drift guard: because the Psychoscript sandbox cannot import `src/rpc.ts`, the window half
keeps its literals in one module (`src/gui/ids.ts`), and a unit test asserts they equal the
`StatusRpc` definition's id and method names.

## R5. Pill: synchronous `show` over a state snapshot, redrawn explicitly

**Decision**: register one composer pill (`AddComposerPill({ id: "limits", … })`). Its
`show(props)` stays synchronous: it reads the current in-memory snapshot (controller state +
provider catalog) and returns `ComposerPillView | null` (hidden for unsupported providers or
no routed session). After every state transition, target change, or catalog refresh, the
window half calls the pill contribution's `Refresh()` (and/or fires a `ScriptSignal` read in
a `View.Memo`) so the host re-invokes `show`/`renderMenu`.

**Rationale**: the 2.6.0 contract makes `show` synchronous by design ("Must be
synchronous") and provides exactly two redraw mechanisms — `Contribution.Refresh()` ("asks
the host to call the contribution's `show` … again") and `ScriptSignal.Fire()` ("adds 1 to
its version and asks the window to redraw"). The existing `SubscriptionController` already
produces complete state snapshots and callbacks, so it maps onto this model without change;
async work (RPC, timers) happens in handlers/tasks, never in `show`.

**Alternatives considered**: polling with `setInterval` redraws — rejected: wasted frames,
and `task`-scheduling already drives refresh timing; per-render `await` — impossible
(synchronous contract).

## R6. Details view: plugin modal dialog (`AddDialog` + `Dialog.Open`)

**Decision**: declare one dialog (`AddDialog({ id: "details", … })`); the pill's activation
opens it with `Dialog.GetService("Dialog").Open("details", { … })`. The body renders the
state projection (adapter title + `detailText`, safe error message, stale block with
"Last successful update") plus the `Refresh` control (busy: `Refreshing...`, disabled,
content frozen) and `Close`. In-place updates on refresh are re-renders of the same open
dialog; `onDismiss` closes without plugin-side focus work.

**Rationale**: the host owns the modal frame — Esc, outside click, placement, and focus
(`DialogSpec.onDismiss`, `DialogService.Open/Close/IsOpen`) — which preserves the dialog
semantics users have (open on demand, close paths, focus return) without reimplementing
focus management in the plugin. A popover menu (`renderMenu`) exists but is anchored,
narrower, and less dialog-like; the spec's dialog contract maps 1:1 onto `AddDialog`.

**Alternatives considered**: composer-pill popover (`renderMenu`) — rejected: popover
placement/width is host-constrained and the interaction reads as a menu, not the documented
details dialog; two surfaces (popover + dialog) — rejected as speculative (YAGNI).

Note for tasks: exact focus-restore micro-behavior (return to pill vs composer) is
host-owned on 2.6.0; verify during Desktop validation (quickstart) and record any deviation
from the 2.5.1 behavior in the verification notes. A validation-observed focus deviation is
a defect: it gets a remediation task closed before SC-002 sign-off, not just a record.

## R7. Interval configuration: a plugin option in opencode.json(c), no settings UI, no store

**Decision**: the refresh interval is the plugin option `refreshIntervalSeconds` in the
user's opencode.json(c), read once at window start from `ctx.options` (host contract ≥ 1.20)
and validated/normalized by the ported core settings rules: whole seconds 30–3600 accepted,
missing/malformed/out-of-range silently normalized to the default 180 with no error
surface. The manifest declares neither `stores` nor `settings_search`; no settings page is
registered.

**Rationale**: settled by user direction (Clarifications 2026-12-17). The interval becomes
user-owned configuration that survives app upgrades and plugin updates by construction —
removing the entire stored-value migration class (formerly SC-004's unverifiable leg) and
the manifest/store drift risk (former checklist item CHK025). `ctx.options` is the
documented host channel for exactly this ("read-only user-configured options for this plugin
from `opencode.json` or package configuration").

**Accepted consequences**: no settings UI and no inline error surface (invalid values fall
back to 180 silently); an interval change applies from the next app start; interval
customizations stored by the 0.5.x release in the host store are no longer read
(documented in FR-006/FR-007 and the README).

**Alternatives considered**: settings page + `Store.Value` (the 2.5.1 design) — rejected per
the user's direction; a hybrid (option + settings page overriding it) — rejected: two
sources of truth for one number violates the simplicity principle.

## R8. Active target: routed session + composer model

**Decision**: the active target is derived from `Sessions.Routed()` (`Session.providerId`,
`Session.modelId`) and, where a composer is visible, `Composer.Model()`
(`providerId`, `modelId`). Changes are observed via `Sessions.RoutedChanged`,
`Sessions.Changed` (session `version` bumps), and `Composer` signals; each change runs the
existing dispose-and-recreate path (`createKeyed` equivalent): abort in-flight work, cancel
timers, ignore late responses, no snapshot reuse.

**Rationale**: `Session` carries `providerId`/`modelId` ("the provider/model the session
runs with") plus a `version` memo counter; `Sessions.RoutedChanged` fires as the window
routes another session. This reproduces the 2.5.1 pair (`sessions.current()` +
`screen.composer.model()`) with the 2.6.0 services.

**Alternatives considered**: reading the model catalog via `Server.Resource` — not needed
for targeting (the server half owns catalog knowledge via `listProviders`); polling sessions
— rejected (signals exist).

## R9. Scheduling and time: host timers behind the existing core ports

**Decision**: `Clock` and `Scheduler` adapters are implemented over the
Psychoscript ambient timers (`setTimeout`/`clearInterval` — "on the host frame clock") and
`task.delay`/`task.signal` (auto-aborted on reload/teardown). The controller keeps owning
no timers directly. The configured interval is constant for the window's session (read from
`ctx.options` at setup, research R7); no `IntervalReader` is needed in the options-based
design.

**Rationale**: the ambient timer surface is part of the contract (host-scheduled,
dispose-safe), and the core ports were designed exactly for this injection; cancellation on
target switch and teardown keeps mapping to abort/cancel.

**Alternatives considered**: `task.spawn` loops with `task.wait` — possible but no simpler
than the interval adapters; app-half scheduling — rejected (R2).

## R10. Language, build, and type-checking for the window half

**Decision**: author the window half in TypeScript under `src/gui` (strict), type-checked
against the published ambient contract (`@opencode/plugin/gui-experimental/tsconfig.json`,
`opencode.d.ts`, `types/plugin.d.ts`, `types/ui.d.ts`) and emitted with `tsc` as plain
CommonJS into `dist/gui/` (`init.js` + modules). No bundler; `vite`, `vite-plugin-solid`,
`solid-js`, `@solidjs/testing-library`, and `jsdom` leave the devDependencies; Biome checks
sources; `pack:check` extends to require `dist/gui/plugin.toml` + `init.js` and forbid the
old `.cjs`.

**Rationale**: Psychoscript loads plain JS with CommonJS module globals
(`module.exports = plugin.defineWindow(...)`) and only built-in host modules
(`@opencode/plugin`, `@opencode/ui`, `@self/*`, `./...`) — no Node built-ins — so the emitted
output must be self-contained plain JS; `tsc` (transpile-only, per-file) is the smallest tool
that satisfies both. The host ships a tsconfig exactly for this checking workflow. The UI is
built with `ui.*` factories (no JSX), so the JSX/Solid toolchain is dead weight.

**Alternatives considered**: hand-written JS in `dist/gui` — rejected (loses strict typing
and contract checking); keeping Vite for the window half — rejected: bundling to a single
file defeats the module loader and drags the Solid toolchain along; JSX (`.tsx` lowered by
the host) — rejected: factories are sufficient and avoid JSX-runtime assumptions.

## R11. Fixture plugin and lifecycle verification on 2.6.0

**Decision**: `tests/fixtures/plugin` becomes a Psychoscript plugin too (its own
`plugin.toml` + `init.js` window half over the same fixture server half), driven by the same
options (`providerID`, `mode`, `pillText`, `detailText`, `errorMessage`, `slowMs`, `secret`);
`scripts/build-fixture.ts` and `scripts/check-package.ts` are updated accordingly;
`bun run lifecycle:check` runs against `opencode2` 2.6.0 (add/list/update/remove).

**Rationale**: the manual-validation matrix (spec FR-012, SC-002) must run on the new
runtime without real accounts; a legacy-CJS fixture GUI would hit the same warning path
FR-002 forbids and could not exercise the real pill/dialog APIs. The lifecycle script already
exists and covers US4.

**Alternatives considered**: live-provider-only validation — rejected: only Moonshot has a
recorded live precedent; the fixture covers every provider matrix cell deterministically.

## R12. Capabilities, i18n, and manifest metadata

**Decision**: the manifest declares no `capabilities` (default-deny; the window half uses
only host-mediated services — Server RPC, Dialog, Sessions, Composer — and no direct
process/network/secret access), no `stores`, and no `settings_search` (the interval is an
opencode.json(c) option, research R7). Fixed safe English strings stay in `src/gui/i18n/en.ts`,
compiled next to `init.js` (no `I18n` service catalogs — the strings are contract-stable
failure messages, not user-choosable locale content). Manifest metadata: `id =
"opencode-limits-pill"`, `name = "Subscription Limits"`, `version` = package version
(0.6.0), `contract = "1.21"`, `entry = "init.js"`, no `app`, `license = "MIT"`. Icon names
for the state table (`status`, `circle-x`, `circle-exclamation`) are re-verified against the
host `IconName` set during implementation (task-level check).

**Rationale**: the schema describes `capabilities` as privileges for process, network,
workspace, secrets, etc. — none of which the window half performs (R4, R7); requesting none
is the minimal, audit-friendly posture. The i18n service is for multi-locale catalogs; the
plugin's texts are fixed English by product contract (README/state tables), so a service
subscription would be speculative.

**Alternatives considered**: declaring `network` "just in case" — rejected (default-deny
exists precisely to prevent this); `locales/en.json` + `I18n` — rejected for now (no second
locale, no user-facing need).

## References

- Release notes: https://opencode.ai/changelog/v2.6.0 (Goodbye Electron: Native Desktop and
  Web on Rune; Experimental Psychoscript GUI Plugins; Breaking changes → GUI plugins).
- `@opencode/plugin@2.6.0` (npm): `dist/host.d.ts` (entrypoint resolution),
  `dist/promise/plugin.d.ts` + `dist/rpc.d.ts` (server half API),
  `gui-experimental/plugin.schema.json` (manifest contract 1.21),
  `gui-experimental/opencode.d.ts` (window/app contract: PluginLibrary, services,
  ComposerPillSpec, DialogSpec, StoreService, ServerService.RpcAsync, ScriptSignal/Refresh),
  `gui-experimental/tsconfig.json` (type-checking setup).
- Current API inventory: repository audit of `src/**` against 2.5.1 (see
  `specs/007-opencode-2.6.0-compat/research.md` §R1 context and `src/*/README.md`).
