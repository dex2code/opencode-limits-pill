# Implementation Plan: Provider-Aware Subscription Limits Pill

**Branch**: `001-provider-limits-pill` | **Date**: 2026-12-13 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-provider-limits-pill/spec.md`

## Summary

Build the foundation of `opencode-limits-pill` as a single OpenCode Desktop plugin package
with two parts:

- A **server part** that owns the built-in provider adapter registry and exposes a typed
  RPC for provider discovery and normalized subscription status.
- A **GUI part** that watches the active model's provider, runs a stateless per-target
  subscription controller, and renders the `ComposerPill` plus an app dialog for details
  or errors.

The production registry ships no provider adapters in this stage. A test-only fixture
package registers a non-production adapter and validates the complete path in OpenCode
Desktop. Settings use a global store with a 180-second default and a 30–3600 second
validation range.

## Technical Context

**Language/Version**: TypeScript 5.9.3; Node.js >= 22.12 (build/test); Bun 1.4.5 (package
manager); OpenCode Desktop 2.5.1.

**Primary Dependencies**: `@opencode/plugin` 2.5.1 (server, GUI, RPC, and Vite preset);
`solid-js` 1.9.21 (app-provided runtime); `effect` 4.1.0 (transitive via
`@opencode/plugin`, app-provided); Vite 7.3.8; `vite-plugin-solid` 2.11.17. Test/quality:
Vitest 5.1.2, jsdom 31.3.0, `@solidjs/testing-library` 0.8.10,
`@testing-library/jest-dom` 8.0.0, Biome 2.6.11, dependency-cruiser 18.9.1.

**Storage**: `Store.global` for `{ refreshIntervalSeconds }` under the plugin namespace;
default 180. OpenCode Desktop 2.5.1 retains the global store on removal, so settings
persist across updates, restarts, and reinstalls (research D9). No subscription snapshots
are persisted. Subscription state is in-memory and discarded on every target change.

**Testing**: Vitest unit and contract tests with fake timers; Solid testing library for
presentational components; dependency-cruiser for module boundaries; a test-only fixture
package (server entry + test adapter + production GUI bundle) for manual end-to-end
validation in OpenCode Desktop.

**Target Platform**: OpenCode Desktop 2.5.1 on macOS, Linux, and Windows. The GUI SDK
`@opencode/plugin/gui` is experimental; the package pins `@opencode/plugin@2.5.1` and
requires retesting on OpenCode upgrades.

**Project Type**: Single npm package; OpenCode Desktop plugin with a server part and a
GUI part (no TUI part).

**Performance Goals**: Pill state visible within 1 second of a session/model change;
details dialog opens within 1 second of activation; default refresh every 180 seconds;
at most one status request in flight per active target.

**Constraints**: No live provider API calls and no production provider adapters in this
stage; adapters are built-in and registered at server composition; no runtime adapter
loading; no cross-session/provider subscription cache; refresh interval is a whole number
of seconds from 30 to 3600; the GUI bundle must be one prebuilt CommonJS file.

**Scale/Scope**: One routed session and one active provider per window; one
`ComposerPill` per mounted composer; zero production adapters (one test fixture adapter);
one global settings store; one typed RPC with two methods.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Result | Evidence |
|------|--------|----------|
| I. SOLID Design | PASS | `core` owns the adapter contract, registry, state machine, and settings rules; `server` and `gui` depend on it. Provider adapters implement one interface; the GUI talks to the server through a narrow `ProviderStatusClient` port. |
| II. Modular Architecture | PASS | Explicit `core`, `rpc`, `providers`, `server`, and `gui` modules with public entries. Dependency direction is `core <- providers/rpc/server/gui`; `gui` never imports `server` or `providers`; `server` never imports `gui`. dependency-cruiser enforces acyclic and forbidden edges. |
| III. Extensibility and Reuse | PASS | Adding a provider is one new `src/providers/<provider-id>/` module plus one registration in `src/providers/index.ts`; no GUI, RPC, or core changes. The registry rejects duplicate provider IDs. The test adapter exercises the same contract. |
| IV. Self-Documenting Code | PASS | TypeScript strict mode, explicit public types, TSDoc on exported APIs, domain names, and module READMEs for `core`, `server`, `providers`, and `gui`. No `any` crosses a public boundary. |
| V. Simplicity and Readability | PASS | One explicit state machine, one controller per target, one RPC, no cache, no runtime adapter loading, and no extra state library. Server/RPC complexity is justified below. |
| Architecture Standards | PASS | Module directories and entries; typecheck, Biome, dependency-cruiser, tests, and build in `bun run verify`; settings injected at composition; concrete timers are created in `gui/setup` and injected into the core controller through `Clock`/`Scheduler` ports; no import-time side effects. |
| Development Workflow & Quality Gates | PASS | Spec and plan exist; every module has a public-contract test; adapter contract suite; UI tests; quickstart; review checklist includes the Constitution Check. |
| Governance | PASS | No constitutional amendment is required. The plan introduces no principle violation or complexity exception. |

**Design complexity justification**: A server part plus RPC is the minimal stable boundary
for future provider API calls. Provider APIs need credentials, server-side network
access, and no browser CORS restrictions; a GUI-only adapter layer would have to move
later and would change the adapter contract. The plan keeps the extra layers to
`core`, `rpc`, `server`, and `gui` and does not add caching, runtime discovery, or a
custom state library. See [research.md](./research.md) D3 for the rejected GUI-only
alternative.

**Post-design re-evaluation (Phase 1)**: PASS. The data model, contracts, and quickstart
are consistent with the specification. No new violations were introduced. The host's
plugin-store behavior on uninstall was confirmed from the OpenCode 2.5.1 source: the host
retains the store, and the specification's assumption and User Story 4 acceptance
scenario 4 were amended to accept retained settings (research D9); this is a platform
behavior check, not a constitutional exception.

## Project Structure

### Documentation (this feature)

```text
specs/001-provider-limits-pill/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── provider-adapter.md
│   ├── status-rpc.md
│   └── ui-state.md
├── checklists/
│   ├── requirements.md
│   └── ux.md
└── tasks.md              # Phase 2 output (/speckit.tasks; not created by /speckit.plan)
```

### Source Code (repository root)

```text
package.json
bun.lock
tsconfig.json
vite.config.ts
vitest.config.ts
biome.json
.dependency-cruiser.cjs
README.md

src/
├── core/                     # Framework-free contracts, state, validation
│   ├── index.ts
│   ├── provider-adapter.ts
│   ├── provider-registry.ts
│   ├── provider-status.ts
│   ├── subscription-state.ts
│   ├── subscription-controller.ts
│   ├── settings.ts
│   ├── errors.ts
│   └── README.md
├── rpc.ts                    # Shared RPC contract (package export "./rpc")
├── providers/                # Built-in provider adapters (none in production yet)
│   ├── index.ts              # Registration point; exports an empty array now
│   └── README.md             # How to add a provider adapter
├── server/                   # OpenCode server part (package export ".")
│   ├── index.ts              # Production composition root
│   ├── plugin.ts             # createServerPlugin({ id, adapters })
│   ├── status-service.ts     # Adapter lookup, validation, error mapping
│   └── README.md
└── gui/                      # Desktop GUI part (package export "./gui-experimental")
    ├── gui.tsx               # Plugin.define entry; default export
    ├── definition.ts         # stores, i18n
    ├── setup.ts              # Composition root: catalog, controller, ComposerPill, SettingsPage
    ├── status-client.ts      # RPC-backed ProviderStatusClient
    ├── pill.ts               # Pure state -> ComposerPillView mapping
    ├── dialog.tsx            # Presentational details/error dialog
    ├── settings.tsx          # Presentational settings page
    ├── i18n/en.ts
    └── README.md

scripts/
├── build-fixture.ts           # Generates the local fixture package
├── check-package.ts           # Verifies exports and tarball contents
└── lifecycle-check.sh         # Runs the native lifecycle commands

tests/
├── unit/
│   ├── core/
│   │   ├── provider-registry.test.ts
│   │   ├── provider-status.test.ts
│   │   ├── settings.test.ts
│   │   ├── subscription-controller.test.ts
│   │   └── refresh-interval.test.ts
│   ├── server/
│   │   ├── status-service.test.ts
│   │   └── plugin.test.ts
│   ├── gui/
│   │   ├── pill.test.ts
│   │   ├── status-client.test.ts
│   │   ├── setup.test.ts
│   │   ├── setup-integration.test.ts
│   │   ├── dialog-lifecycle.test.ts
│   │   ├── settings-store.test.ts
│   │   └── interval-change.test.ts
│   └── providers/
│       ├── extensibility.test.ts
│       └── production-catalog.test.ts
├── helpers/
│   ├── fakes.ts
│   └── ui.tsx
├── contract/
│   ├── adapter-suite.ts
│   └── provider-adapter.test.ts
├── ui/
│   ├── dialog.test.tsx
│   └── settings.test.tsx
├── setup.ts
└── fixtures/
    ├── test-adapter.ts       # Non-production adapter; not shipped
    ├── fixture-server.ts     # Server fixture that registers the test adapter
    └── plugin/               # Generated local package for manual quickstart
```

**Structure Decision**: Single-package, two-part plugin. The server owns provider-specific
code; the GUI owns composer/dialog/settings and consumes only normalized RPC data. The
dependency graph is `core <- providers/rpc/server/gui`, with `providers -> core`,
`rpc -> core`, `server -> core + rpc + providers`, and `gui -> core + rpc`. Tests mirror
the modules; the fixture package is generated under `tests/fixtures/plugin` and excluded
from the published package.

## Complexity Tracking

No constitution violations or complexity exceptions are required. The server/RPC split is
covered by the design justification above.

## Open Risks

| Risk | Handling |
|------|----------|
| Host retains plugin-scoped stores on uninstall (research D9, confirmed from OpenCode 2.5.1 source). | Accepted: the spec assumption and User Story 4 acceptance scenario 4 were amended 2026-12-14; reinstall retains the saved interval. Runtime cleanup (pill/dialog/refresh) is still guaranteed. |
| GUI SDK is experimental and may change with OpenCode releases. | Pin `@opencode/plugin@2.5.1`; retest on upgrades; keep the GUI adapter thin. |
| RPC JSON Schema output is `unknown` in TypeScript. | Add a runtime decoder and contract tests for every response shape. |
| `opencode2 plugin add` may reject a local tarball. | Use a prerelease registry or a supported Git/file specifier for the lifecycle test. |

## Generated Artifacts

- [research.md](./research.md) — Phase 0 decisions and sources.
- [data-model.md](./data-model.md) — entities, state transitions, validation, persistence.
- [contracts/provider-adapter.md](./contracts/provider-adapter.md) — adapter interface.
- [contracts/status-rpc.md](./contracts/status-rpc.md) — server/GUI wire contract.
- [contracts/ui-state.md](./contracts/ui-state.md) — pill/dialog/settings projection.
- [quickstart.md](./quickstart.md) — end-to-end validation guide.
