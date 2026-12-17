# Implementation Plan: OpenCode Desktop 2.6.0 Compatibility

**Branch**: `007-opencode-2.6.0-compat` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-opencode-2.6.0-compat/spec.md`

## Summary

Re-target the plugin at OpenCode Desktop 2.6.0, whose desktop moved off the Electron/SolidJS
plugin runtime (breaking change in the 2.6.0 changelog). The split follows the halves the
host itself distinguishes:

- **Server half: kept.** `src/server`, `src/core`, `src/providers`, `src/rpc.ts` carry over
  essentially unchanged — the 2.6.0 Promise-plugin host preserves `Plugin.define`,
  `ctx.rpc.register`, and the `ctx.provider`/`ctx.integration` credential chain (verified in
  `@opencode/plugin@2.6.0` `dist/promise/plugin.d.ts`). Only the pinned dependency moves
  2.5.1 → 2.6.0.
- **Window half: rewritten.** The SolidJS CJS bundle (`src/gui` → `dist/gui-experimental.cjs`)
  is replaced by a zero-build Psychoscript plugin: a `plugin.toml` manifest (contract 1.21)
  plus a plain-JS `init.js` window half (`plugin.defineWindow`) compiled from TypeScript.
  The pill becomes an `AddComposerPill` contribution, the details/error view an
  `AddDialog` modal, and the configured interval a plugin option
  (`refreshIntervalSeconds`) read from opencode.json(c) via `ctx.options` — no settings
  page and no host store (Clarifications 2026-12-17). The window half talks to the
  unchanged server half over `ServerService.RpcAsync("opencode-limits-pill", …)`
  (`POST /api/rpc/<id>/<method>`).
- `src/core` (state machine, controller, settings, errors) is reused **unchanged** inside the
  window half; its host ports (`Clock`, `Scheduler`, `IntervalReader`, transport-free) get new
  adapters over host services. Providers, validation, failure messages stay byte-identical
  (spec FR-008).

Per spec clarification: 2.6.0 is the only supported desktop target; the 2.5.1-era interface
is dropped (FR-014) and the package bumps 0.5.0 → 0.6.0.

**Terminology**: spec.md's *interface half* / *background half* = the host's *window half* /
*server (Promise) half* used throughout this plan and the contracts; the Psychoscript *app
half* is not used (research §R2).

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict; server/core unchanged); the window half is
authored in TypeScript under `src/gui` and emitted as plain CommonJS JavaScript into
`dist/gui/` (Psychoscript loads plain `.js`; zero-build on the host side). Node.js >= 22.12;
Bun 1.4.5.

**Primary Dependencies**: `@opencode/plugin` **2.6.0** (Promise-plugin host for the server
half; `gui-experimental` ambient contract types 1.21 for the window half). **Removed**: the
GUI build chain — `vite`, `vite-plugin-solid`, `solid-js` (+ peer), `@solidjs/testing-library`,
`jsdom`. `effect` stays only as a devDependency for transitive typing; the runtime `effect`
peer dependency is dropped (2.6.0 ships `effect 4.1.0` as a direct dependency of
`@opencode/plugin`, verified in its `package.json`).

**Storage**: none of the plugin's own. The refresh interval is user configuration in
opencode.json(c) (`refreshIntervalSeconds`), read once at window start via the host
(`ctx.options`) and validated/normalized by the core settings rules (silent 180 default);
the plugin persists nothing and the manifest declares no stores. Provider credentials are
resolved per retrieval by the server half; nothing else is persisted.

**Testing**: Vitest unit tests — existing `core`/`server`/`providers` suites unchanged; new
`tests/unit/gui` suites with deterministic doubles for the host services (`ServerService`,
`Store`, `Dialog`, sessions/composer signals, task/timers); RPC-literal drift-guard test
(`src/rpc.ts` ↔ window-half literals). GUI DOM testing is gone with Solid (no DOM). Manual
Desktop 2.6.0 validation per [quickstart.md](./quickstart.md); native lifecycle via
`bun run lifecycle:check` against `opencode2` 2.6.0.

**Target Platform**: OpenCode Desktop 2.6.0 (Psychoscript GUI contract 1.21) on macOS,
Linux, Windows; manual checks on macOS. Not 2.5.1 (spec FR-014).

**Project Type**: single npm package; OpenCode Desktop plugin with two halves: a Promise
(server) plugin and a Psychoscript (GUI) plugin delivered from one package.

**Performance Goals**: pill visible ≤ 5 s after selecting a supported model (SC-001);
`ComposerPillSpec.show` stays synchronous (no awaits in the render path — status work is
task/RPC async); refresh cadence unchanged (immediate + configured interval, default 180 s,
single-flight).

**Constraints**: zero new runtime dependencies; API keys never leave the server half
(FR-010 — the window half performs no provider HTTP and holds no secrets); the host must log
no legacy-format warnings for the plugin (FR-002); manifest `capabilities` stays empty
(default-deny — the window half uses only host-mediated services: Server, Store, Dialog,
Sessions, Composer, task/console); interval validation is silent normalization to the
180-second default (FR-006 — no inline error surface exists in the options-based design);
each desktop window hosts its own window-half instance (per-window pill, dialog, and
refresh schedule per FR-016; the settings store is shared app-wide).

**Scale/Scope**: single-user desktop plugin, 4 built-in provider adapters (untouched), one
window half, one settings page row. No web scale.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Verdict | Evidence |
|---|-----------|---------|----------|
| 1 | I. SOLID Design | PASS | Each half keeps one reason to change: server half owns retrieval + credentials; window half owns presentation + scheduling; `src/core` keeps the state machine. The window-half rewrite happens behind the same core ports; no consumer logic mixes into rendering. |
| 2 | II. Modular Architecture | PASS | New module boundary is `src/gui` (rewritten): depends only on `core` + its own files; host access goes through explicit adapter ports (RPC client over `ServerService`, `Clock`/`Scheduler`/`IntervalReader` over host `task`/timers, store over `Store.Value`, dialog over `DialogService`) injected at the `init.js` composition root. `depcruise` rules extended accordingly (gui ↛ server/providers/rpc/node packages). |
| 3 | III. Extensibility and Reuse | PASS | Providers untouched; the host contract is versioned (`plugin.toml` `contract = "1.21"`); dropping 2.5.1 follows the documented migration path: users on 2.5.1 keep the published 0.5.x release (spec FR-014, Clarifications 2026-12-17). |
| 4 | IV. Self-Documenting Code | PASS | Window-half TS sources document their contracts; generated `dist/gui/*.js` is build output (not hand-maintained) and is excluded from lint/review surface; README updated in the same change (tasks). |
| 5 | V. Simplicity and Readability | PASS | No app half (server half already owns network/secrets), no JSX layer over the `ui.*` factories, no new abstractions beyond the existing core ports, zero new dependencies. |

**Gates**: PASS — no violations to justify. Re-checked after Phase 1 design: the contract
artifacts ([contracts/](./contracts/)) keep every host touchpoint behind a named port; no
violations added.

## Project Structure

### Documentation (this feature)

```text
specs/007-opencode-2.6.0-compat/
├── plan.md              # This file
├── research.md          # Phase 0 output: platform decisions, all resolved
├── data-model.md        # Phase 1 output: manifest, store, projections, snapshots
├── quickstart.md        # Phase 1 output: Desktop 2.6.0 validation guide
├── contracts/           # Phase 1 output
│   ├── plugin-manifest.md   # plugin.toml contract + host entrypoint resolution
│   ├── status-rpc.md        # unchanged StatusRpc + window→server transport
│   └── gui-surface.md       # pill / dialog / settings / store surface on 2.6.0
└── tasks.md             # Phase 2 output (/speckit.tasks — NOT created here)
```

### Source Code (repository root)

```text
src/
├── core/                # UNCHANGED: contracts, subscription state machine + controller,
│                        #   settings, provider registry, errors (framework-free)
├── rpc.ts               # UNCHANGED: typed StatusRpc for the server half (Node contract)
├── providers/           # UNCHANGED: deepseek / zai-coding-plan / moonshot adapters
├── server/              # UNCHANGED: plugin setup, registry, status service,
│                        #   credential resolver, RPC host (dep bump only)
└── gui/                 # REWRITTEN: Psychoscript window half (TS sources, ambient
                         #   globals from @opencode/plugin/gui-experimental)
    ├── index.ts         #   composition root: window setup, port wiring, interval from ctx.options
    ├── ids.ts           #   contract literals: plugin/contract/rpc ids, contribution/dialog ids
    │                    #     (drift-guard test target)
    ├── status-client.ts #   ProviderStatusClient over a ServerService port (RpcAsync)
    ├── target.ts        #   routed session / composer model → active target
    ├── pill.ts          #   SubscriptionState → pill projection (ported projectPill)
    ├── dialog.ts        #   details/error dialog render + Refresh control
    ├── scheduler.ts     #   Clock/Scheduler adapters over host timers (interval constant per session)
    └── i18n/en.ts       #   fixed English strings (ported)

dist/
└── gui/                 # EMITTED: plugin.toml + init.js + i18n module (plain CommonJS),
                         #   published; package export "./gui-experimental" → "./dist/gui"

tests/
├── contract/            # UNCHANGED: adapter contract suites
├── unit/core|server|providers/     # UNCHANGED
├── unit/gui/            # REWRITTEN: doubles for ServerService/Store/Dialog/sessions/
│                        #   composer/task; controller+projection+lifecycle coverage
├── helpers/             # deterministic fakes (GUI DOM helpers removed)
└── fixtures/            # fixture plugin becomes Psychoscript: plugin.toml + init.js
```

**Structure Decision**: keep the single-package layout. The published Psychoscript GUI
lives at `dist/gui/` and is exposed through the existing `./gui-experimental` export —
`@opencode/plugin`'s host resolver (2.6.0 `dist/host.d.ts`) detects `plugin.toml` in that
directory and loads it as `{format: "psychoscript", manifest}`; a leftover `.cjs` bundle
would load as `legacy-cjs` with a host warning, which FR-002 forbids. The old SolidJS
sources and the Vite pipeline are deleted rather than kept in parallel (no dual-version
support, spec FR-014).

## Complexity Tracking

> Fill ONLY if Constitution Check has violations that must be justified

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| (none) | | |
