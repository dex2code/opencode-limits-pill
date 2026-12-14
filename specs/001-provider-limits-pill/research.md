# Phase 0 Research: Provider-Aware Subscription Limits Pill

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Date**: 2026-12-13

## Decisions

### D1. UI surface: ComposerPill plus an app dialog

**Decision**: Render the pill with `ComposerPill` from `@opencode/plugin/gui`. Open the
expanded view with `ctx.dialogs.open` and the app's `ctx.ui.Dialog` frame.

**Rationale**: `ComposerPill` is explicitly the pill row above a session's composer. Its
`show(input)` callback is reactive, receives the routed session and screen, and returns a
view or `undefined` to hide. It supports `label`, `icon`, `tone`, `title`, `run`, and
`menu`. A `run` callback opens a host dialog; the host owns the modal frame and
Escape/outside-click dismissal. The dialog's Close button uses `autofocus`; on every close
path, focus moves to the visible pill for the current target while its element is still
mounted; when the pill is hidden or a session change remounts the session screen, focus
moves to `ctx.screen.current()?.composer.focus()`. OpenCode keys the session screen by
session, so the newly mounted pill cannot be focused through the SDK.

**Alternatives considered**:

- `TitlebarItem`: the titlebar, not above the composer. Rejected.
- `Slot` (`session.header`, `window.bottom`, etc.): the wrong location and not a pill.
- `Panel`: a side panel, not a compact status surface. Rejected.
- `ComposerPill.menu`: a popover, not the requested modal. Rejected for the details view.

**Sources**: [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) — Composer
pills, Dialogs, App components.

### D2. Active provider detection

**Decision**: Read the active model from
`input.screen.composer.model()` inside `ComposerPill.show` and from
`ctx.screen.current()?.composer.model()` in the active-target controller. Use
`providerID` to select an adapter and include `modelID` in the target key so a model
change within the same provider also starts a fresh retrieval.

**Rationale**: The GUI docs define `Composer.model()` as the model for the next prompt in
the routed session. It is reactive and returns `undefined` while the catalog loads, when
no connected provider offers the model, and in subagent sessions. The provider ID is
therefore available without a server round trip, and model/provider changes are observed
naturally by Solid reactivity.

**Alternatives considered**:

- Server session hooks/events: more moving parts and a server round trip before the GUI
  can decide whether to show a pill. Rejected.
- Polling `ctx.sessions.current()`: not reactive per composer and unnecessary.

**Sources**: [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) — Read and write
the prompt, Choose the model, Sessions and the session screen; `ComposerPillProps` in
`@opencode/plugin@2.5.1`.

### D3. Server-side provider adapters behind RPC

**Decision**: Put provider adapters in the server part of the package. The server owns
the adapter registry; the GUI calls a typed RPC (`listProviders`, `fetchStatus`) through
`ctx.client.rpc(...)`. The production registry is empty in this stage; a test-only
fixture server registers a test adapter.

**Rationale**: Provider API calls will need credentials, network access, and no browser
CORS restrictions; those belong in the OpenCode server. The GUI only needs normalized
display text and error details. Keeping the adapter contract on the server avoids a
later architectural move and matches the spec's adapter boundary. The GUI's
`ProviderStatusClient` is a narrow port, so GUI tests can inject a fake client.

**Alternatives considered**:

- GUI-only adapters: simpler now, but future provider API calls would move from the
  renderer to the server and change the boundary. Rejected.
- Runtime-loaded adapter packages: forbidden by the specification (built-in only).

**Sources**: [Building plugins](https://opencode.ai/docs/build/plugins/), [Server
plugins](https://opencode.ai/docs/build/plugins/server), [Plugin
RPC](https://opencode.ai/docs/build/plugins/rpc).

### D4. Stateless subscription controller

**Decision**: Use a pure `SubscriptionController` per active target. A target is
`{ sessionKey, providerID, modelID }`. On target change, dispose the previous
controller, abort its in-flight request, close its dialog, and create a new controller in
the `retrieving` state. The controller owns the refresh schedule decisions and the
loaded/failed/stale transition, but receives `Clock`/`Scheduler` port implementations
from `gui/setup`; it never creates a timer. It has no cross-target cache.

**Rationale**: This directly implements the specification's stateless behavior and
prevents late responses from a previous provider from updating the pill. A pure
controller is testable with fake timers and a fake `ProviderStatusClient`; the GUI binding
is only a `createKeyed` owner plus a Solid signal.

**Alternatives considered**:

- A global state store keyed by provider: violates the stateless requirement.
- UI-driven timers inside the pill render: side effects in render, hard to test. Rejected.

**Sources**: [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) — `createKeyed`,
create and dispose owners; [Plugin RPC](https://opencode.ai/docs/build/plugins/rpc) —
cancellation with `context.signal`.

### D5. Settings: Store.global plus a SettingsPage

**Decision**: Declare a global store `settings` with
`refreshIntervalSeconds` (default 180). Read it as
`ctx.stores.settings.value.refreshIntervalSeconds`. Update it from a `SettingsPage`
rendered with `SettingsLayout`, `SettingsSection`, `SettingsRow`, and `TextInput`.
Validate whole seconds in the 30–3600 range before writing. The controller normalizes
invalid stored values to 180.

**Rationale**: `Store.global` is the SDK's durable plugin-scoped window state and is
loaded before `setup`. A settings page is the user-facing surface required by the
specification. `TextInput` has no number type, so the page keeps a draft string and
validates it on submit/blur.

**Alternatives considered**:

- Plugin options in `opencode.json`: not user-facing and requires manual file editing.
- `Store.session`: settings would be per session, not global.

**Sources**: [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) — Stored state,
Settings pages, Settings components.

### D6. Packaging and build

**Decision**: One npm package named `opencode-limits-pill` with:

- `.` → `src/server/index.ts` (server part)
- `./rpc` → `src/rpc.ts` (typed RPC contract)
- `./gui-experimental` → `dist/gui-experimental.cjs` (prebuilt GUI bundle)

Build the GUI with Vite 7 and the `@opencode/plugin/gui/vite` preset. Keep
`@opencode/plugin`, `effect`, `solid-js`, Electron, and Node built-ins external as
required by the preset. Publish with `src` and `dist`.

**Rationale**: This is the documented package shape for a plugin with a server part, a
GUI part, and RPC. The GUI bundle must be one CommonJS file. The native
`opencode2 plugin add opencode-limits-pill` command installs an npm package; a single
package keeps server, RPC, and GUI in sync.

**Alternatives considered**:

- Separate GUI and server packages: more release coordination and a split plugin ID.
  Rejected.
- Runtime adapter packages: forbidden by the specification.

**Sources**: [Building plugins](https://opencode.ai/docs/build/plugins/) — Package
exports and publishing; [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) —
Build the bundle, Where GUI entries load; [Plugins](https://opencode.ai/docs/plugins/) —
Desktop plugin installation.

### D7. Testing strategy

**Decision**: Use Vitest 5 with jsdom for unit, contract, and UI tests; use
`@solidjs/testing-library` for presentational components; use fake timers for refresh
and staleness. Add a test-only fixture package with a fixture server and test adapter for
manual end-to-end validation in OpenCode Desktop. The production bundle contains no
provider adapter.

**Rationale**: The controller, registry, settings validation, RPC DTO decoding, and
state-to-view mapping are pure enough for fast unit tests. The fixture package exercises
the real SDK surfaces (`ComposerPill`, dialogs, settings, RPC) without shipping fake
providers.

**Alternatives considered**:

- Only E2E tests: too slow for state-machine and failure matrix coverage.
- Shipping a demo adapter: violates FR-022 and can mislead users.

**Sources**: [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) — The window,
Dialogs, Settings.

### D8. Verified versions

**Decision**: Target OpenCode Desktop 2.5.1 and pin `@opencode/plugin` to 2.5.1. Use
TypeScript 5.9.3, Vite 7.3.8, `vite-plugin-solid` 2.11.17, `solid-js` 1.9.21,
Vitest 5.1.2, jsdom 31.3.0, `@solidjs/testing-library` 0.8.10, Biome 2.6.11,
dependency-cruiser 18.9.1, Node.js ≥22.12, and Bun 1.4.5.

**Rationale**: The local CLI reports OpenCode v2.5.1; npm reports
`@opencode/plugin@2.5.1` with `effect@4.1.0` and optional peers for
`solid-js`, `vite`, and `vite-plugin-solid`. The GUI API is marked experimental, so the
SDK version is pinned and the plugin must be retested when OpenCode updates. Node 22.12+
is the Vite 7 floor; the local Node is 26.15.0.

**Sources**: [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) — experimental
API note; [@opencode/plugin 2.5.1](https://www.npmjs.com/package/@opencode/plugin/v/2.5.1);
local `opencode2 --version` (v2.5.1), `npm view @opencode/plugin@2.5.1`, `node --version`.

### D9. Settings cleanup on plugin removal — accepted retention

**Decision**: Use `Store.global` for settings and accept that OpenCode Desktop 2.5.1
retains the plugin-scoped store on `opencode2 plugin remove`. On 2026-12-14 the spec
assumption and User Story 4 acceptance scenario 4 were amended: updates, restarts, and
reinstalls preserve the saved refresh interval; a fresh install with no stored value
starts at 180 seconds. Runtime cleanup on removal (pill, dialog, refresh) is still
required and remains guaranteed by the plugin cleanup.

**Rationale**: OpenCode documents plugin removal only as removal from global
configuration; it does not delete stored plugin state. The 2.5.1 source confirms
`opencode2 plugin remove` only edits the global config
(`packages/cli/src/commands/handlers/plugin/remove.ts`). The GUI store is keyed
`plugin.<id>.<key>` (`packages/app/src/runtime/plugin/stores.ts`), and the plugin host's
`teardown`/`forget` do not remove persisted entries
(`packages/app/src/runtime/plugin/instance-machine.ts`). There is no uninstall hook;
clearing the store in `onCleanup` would also wipe settings on update or quit. The plugin
therefore cannot clear its store on removal without breaking persistence across updates
and restarts.

**Verification status (2026-12-14)**: Store retention is confirmed from the OpenCode
2.5.1 source and accepted by the amended specification; the release gate is resolved by
that amendment. A local Git specifier was tried in an isolated temporary HOME.
`opencode2 plugin add git+file:///...` failed with `NpmInstallFailedError: git dep
preparation failed`; the CLI passed npm flags to an `opencode` command and reported
`Unrecognized flag: --force`, `--cache`, and other npm flags. The path was closed by
publishing instead: `opencode-limits-pill@0.1.0` was published to the public npm registry,
and `opencode2 plugin add`, `plugin update`, `plugin remove`, and a reinstall were
verified against it (see `quickstart.md` §8). The maintainer confirmed the running
application behaves correctly after the cycle.

**Sources**: [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) — Stored state,
Reload and updates; [Plugins](https://opencode.ai/docs/plugins/) — removal from config;
`opencode2 plugin remove --help`; OpenCode 2.5.1 source
(`packages/cli/src/commands/handlers/plugin/remove.ts`,
`packages/app/src/runtime/plugin/stores.ts`,
`packages/app/src/runtime/plugin/instance-machine.ts`).

### D10. Native lifecycle test path

**Decision**: Use a local fixture package in `opencode.json(c)` for UI end-to-end
validation, because the CLI's `plugin add` accepts an npm registry or Git package
specifier, not an arbitrary local directory. Test the exact native lifecycle commands
after packaging: use a Git/file specifier if the CLI accepts it, otherwise publish a
prerelease to npm (or a private registry) and run the three commands. Include
`npm pack --dry-run` in the release check.

**Resolution (2026-12-14)**: The full version `opencode-limits-pill@0.1.0` (not a
prerelease) was published to npm, and the three native commands plus a reinstall were
verified against it; `npm pack --dry-run` was part of the release check. The local
fixture package remains the UI end-to-end path; Git/file specifiers stay untested.

**Rationale**: The spec requires `opencode2 plugin add|update|remove opencode-limits-pill`;
the GUI docs say users install published packages. Local fixture testing proves the UI
without publishing; the native command test proves the distribution path.

**Sources**: [Plugins](https://opencode.ai/docs/plugins/) — local and published plugins;
`opencode2 plugin add --help`, `opencode2 plugin update --help`, and
`opencode2 plugin remove --help` (verified locally).

## Open Risks

| Risk | Mitigation |
|------|------------|
| GUI API is experimental and may change between OpenCode releases. | Pin `@opencode/plugin@2.5.1`; retest on each OpenCode upgrade; keep the GUI adapter thin. |
| Plugin-scoped stores survive `opencode2 plugin remove`. | Accepted; the spec assumption and User Story 4 acceptance scenario 4 were amended 2026-12-14 (D9). Reinstall retains the saved interval; runtime cleanup on removal is unaffected. |
| Provider APIs may have CORS/auth constraints if adapters later move to the GUI. | Adapters are server-side from the start; the GUI only calls RPC. |
| RPC JSON Schema output is `unknown` in TypeScript. | Add a small runtime decoder and contract tests for every RPC response. |
| `opencode2 plugin add` may not accept a local tarball. | Resolved 2026-12-14: the lifecycle was verified against the published `opencode-limits-pill@0.1.0` (quickstart §8); Git/file specifiers remain unsupported. |
