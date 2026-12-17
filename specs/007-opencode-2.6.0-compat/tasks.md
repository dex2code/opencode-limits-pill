---
description: "Task list for OpenCode Desktop 2.6.0 Compatibility"
---

# Tasks: OpenCode Desktop 2.6.0 Compatibility

**Input**: Design documents from `/specs/007-opencode-2.6.0-compat/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Tests are included because the constitution requires automated tests for every module's public contract, the plan's Technical Context names the suites (existing `core`/`server`/`providers` suites unchanged; new `tests/unit/gui` suites over deterministic host-service doubles; the RPC-literal drift guard), and `quickstart.md` gates delivery on `bun run verify` plus manual Desktop validation. The specification does not mandate TDD; tasks are nevertheless ordered test-first within each phase.

**Organization**: Tasks are grouped by user story. The Psychoscript window half is one shared runtime: US1 delivers the working pill + dialog (MVP), US2 adds the options-based interval configuration and the documentation path, US3 verifies provider-display parity (providers are frozen — FR-008), US4 covers packaging and lifecycle. The Psychoscript fixture plugin rebuild is foundational because every story's manual validation runs through it (FR-012). Per Clarifications 2026-12-17, the refresh interval is a plugin option in opencode.json(c) (`refreshIntervalSeconds` via `ctx.options`): no settings page, no host store, no `IntervalReader`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other tasks in the same batch (different files, no dependency on an incomplete task).
- **[Story]**: User story label (`US1`–`US4`); setup, foundational, and polish tasks have no story label.
- Every task names the exact repository path that it creates or changes.

## Path Conventions

Single package at the repository root: production code in `src/` (window half) and `dist/gui/` (emitted Psychoscript plugin + manifest), server half unchanged in `src/server`, tests in `tests/`, feature documentation in `specs/007-opencode-2.6.0-compat/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish the green baseline and move the package onto the 2.6.0 platform.

- [X] T001 Run `bun run verify` on the unmodified workspace and record in this file's Notes section: the passing baseline and the suites that pin unchanged behavior for this feature — `tests/contract/` (adapter contract suite), `tests/unit/core/`, `tests/unit/server/`, `tests/unit/providers/` (spec FR-008 freezes provider behavior). The legacy `tests/unit/gui/` and `tests/ui/` suites are scheduled for replacement (T005), not pinned.
- [X] T002 [P] Update `package.json`: `@opencode/plugin` `2.5.1` → `2.6.0` (plan §R1); drop `peerDependencies` `effect` and `solid-js` entirely (2.6.0 ships `effect 4.1.0` as a direct dependency; `solid-js` is gone from the GUI); remove devDependencies `vite`, `vite-plugin-solid`, `solid-js`, `@solidjs/testing-library`, `jsdom`; bump `version` to `0.6.0`; run `bun install` to regenerate `bun.lock`.
- [X] T003 Update the `exports` map in `package.json`: `"./gui-experimental"` → `"./dist/gui"` (directory containing `plugin.toml`) per contracts/plugin-manifest.md "Host entrypoint resolution"; keep `"."` → `./src/server/index.ts` and `"./rpc"` → `./src/rpc.ts` unchanged. (depends on T002 — same file)
- [X] T004 [P] Create `tsconfig.gui.json`: strict TypeScript for `src/gui` against the published contract types — the project's strictness flags, `target ES2022`, `module: "commonjs"`, with a `noEmit` type-check pass and an emit pass for the build (T007), `types: []`, ambient declarations from `node_modules/@opencode/plugin/gui-experimental/` (`opencode.d.ts`, `types/plugin.d.ts`, `types/ui.d.ts`, per its shipped `tsconfig.json`) mapped for `@opencode/plugin` and `@opencode/ui`; exclude `src/gui` from the main `tsconfig.json` (plan §R10).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The shared window-half infrastructure every user story consumes: legacy chain removal, manifest, build pipeline, contract literals, host ports, scheduling adapters, and the Psychoscript fixture.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T005 [P] Delete the legacy SolidJS GUI chain so the tree type-checks without the removed dependencies: `src/gui/gui.tsx`, `src/gui/setup.ts`, `src/gui/definition.ts`, `src/gui/pill.ts`, `src/gui/dialog.tsx`, `src/gui/settings.tsx`, `src/gui/status-client.ts`, `src/gui/i18n/`, `vite.config.ts`, `tests/ui/`, the old `tests/unit/gui/` suites, `tests/setup.ts` jsdom cleanup, and the Solid helpers in `tests/helpers/`; update `vitest.config.ts` (drop `vite-plugin-solid` and the jsdom environment → `environment: "node"`). `src/server`, `src/core`, `src/providers`, `src/rpc.ts`, `tests/contract/`, `tests/unit/{core,server,providers}/`, `tests/helpers/` non-Solid fakes stay untouched (spec FR-008, FR-014).
- [X] T006 Author the Psychoscript manifest at `src/gui/manifest/plugin.toml` per data-model.md §1 `PluginManifest` and contracts/plugin-manifest.md: `id = "opencode-limits-pill"` (`PluginManifest.id`, equal to the server half's `Plugin.define` id), `name = "Subscription Limits"` (`PluginManifest.name`), `version = "0.6.0"` (`PluginManifest.version`, synced to `package.json`), `contract = "1.21"` (`PluginManifest.contract`), `entry = "gui/init.js"` (`PluginManifest.entry`, emitted from `src/gui/init.ts`; the emitted plugin folder carries `gui/` + `core/`, research §R10 layout), `description` — one sentence (`PluginManifest.description`), `license = "MIT"` (`PluginManifest.license`) — confirm the TOML form (SPDX string vs `[license]` table) against `@opencode/plugin/gui-experimental/plugin.schema.json` before first emit; T029 accepts either. No `app`, no `capabilities`, no `stores`, no `settings_search` (research §R7/R12).
- [X] T007 Build the emit pipeline: `scripts/build-gui.ts` — type-check `src/gui` + `src/core` with `tsconfig.gui.json`, emit plain CommonJS JavaScript to `dist/gui/` (layout `dist/gui/gui/**` + `dist/gui/core/**`, manifest at the plugin-folder root, entry `gui/init.js`), copy `src/gui/manifest/plugin.toml` to `dist/gui/plugin.toml`; update `package.json` scripts — `typecheck` runs the main `tsc --noEmit` plus `tsc -p tsconfig.gui.json --noEmit`, `build` runs the emit script (replacing `vite build`), `lint` drops `vite.config.ts`; add `dist/gui` outputs to `.npmignore`/`files` expectations per scripts/check-package.ts (full guard update lands in T029). (depends on T004, T005, T006)
- [X] T008 [P] Create the contract-literals module `src/gui/ids.ts`: plugin id, RPC id `"opencode-limits-pill"` and method names `"listProviders"`/`"fetchStatus"` (contracts/status-rpc.md), option key `"refreshIntervalSeconds"` (data-model.md §2 `ConfiguredInterval` key), contribution ids `"limits"` (composer pill) / `"details"` (dialog) (contracts/gui-surface.md). Add the failing drift-guard test `tests/unit/gui/ids.test.ts` asserting these literals equal the `StatusRpc` definition's id and method names imported from `../../src/rpc` (contracts/status-rpc.md "Consistency rules"), then make it pass.
- [X] T009 [P] Define the host ports and deterministic doubles: `src/gui/ports.ts` — `StatusPort` (wraps `ServerService.RpcAsync` per contracts/status-rpc.md), `DialogPort` over `DialogService` (`data-model.md` §7 `DialogData`), `TargetSource` over `Sessions`/`Composer` (`data-model.md` §3 `ActiveTarget`), `OptionsPort` (reads `ctx.options` once at setup: `ConfiguredInterval` per data-model.md §2), `Clock`/`Scheduler` (core ports, plan §R9); `tests/helpers/gui-fakes.ts` — deterministic fakes with manual clocks/schedulers, queued RPC responses, and recording dialogs (pattern of the existing `tests/helpers/fakes.ts`).
- [X] T010 [P] Implement the scheduling adapters `src/gui/scheduler.ts`: `Clock`/`Scheduler` over the Psychoscript ambient timers (`setTimeout`/`clearInterval` on the host frame clock) and `task.delay`/`task.signal` with clean abort on reload/disable/window-close; the interval is constant for the window's session (read from `OptionsPort`, data-model.md §2 domain: whole seconds 30–3600, default 180; spec FR-005). Write `tests/unit/gui/scheduler.test.ts` first (failing), deriving expectations from the core controller port semantics and spec FR-005 — immediate first tick, periodic reschedule from completion, single-flight, cancel-on-dispose, clean abort on reload/disable/window-close; then implement to green. (The old GUI suites are deleted in T005 — do not reference them.) (depends on T009)
- [X] T011 [P] Rebuild the fixture plugin as a Psychoscript plugin for manual validation (FR-012): `tests/fixtures/plugin/` gains its own `plugin.toml` (same field rules as data-model.md §1 `PluginManifest`, fixture `id`/`name`) and a plain-JS `init.js` window half (`plugin.defineWindow`) that registers a composer pill and dialog driven by the existing options (`providerID`, `mode` `success|fail|slow|fail-once|fail-after-success`, `pillText`, `detailText`, `errorMessage`, `slowMs`, `secret`), alongside the unchanged fixture server half; update `scripts/build-fixture.ts` to emit the manifest + JS instead of copying the old `.cjs` bundle.

**Checkpoint**: Foundation ready — the package is on `@opencode/plugin@2.6.0`, the manifest and emit pipeline exist, ports and fakes are in place, and `bun run verify` is green again (typecheck ×2, lint, depcruise, tests, gui emit). User story work can begin.

---

## Phase 3: User Story 1 — The pill works fully on OpenCode Desktop 2.6.0 (Priority: P1) 🎯 MVP

**Goal**: On Desktop 2.6.0, for a routed session whose provider is supported, the pill appears above the composer with all five states, opens the details/error dialog, refreshes on schedule and on demand (spec US1, FR-001/FR-003/FR-004/FR-005, FR-016 per-window).

**Independent Test**: Per quickstart.md §Install and §Scenario matrix steps 1–3: install on a fresh Desktop 2.6.0 with the fixture (or a live supported provider), select its model, and verify state cycle, dialog open/close/in-place update, refresh freeze + `Refreshing...`, and hiding for unsupported providers — all without the legacy bundle.

### Tests for User Story 1

> Write these first; ensure they FAIL before the implementation tasks land.

- [X] T012 [P] [US1] Add the failing status-client tests in `tests/unit/gui/status-client.test.ts` over `StatusPort` doubles: `listProviders` decodes `{providerIDs}` and caches the catalog; `fetchStatus {providerID}` decodes the `loaded|failed|unsupported` payload shapes with the canonical core decoders (`data-model.md` §4 `StatusSnapshot`; contracts/status-rpc.md); a transport rejection maps to the generic safe failure (no raw error text escapes) per contracts/status-rpc.md and spec FR-010.
- [X] T013 [P] [US1] Add the failing pill projection tests in `tests/unit/gui/pill.test.ts`: all five states per data-model.md §5 — hidden (no supported provider / no routed session → no view), retrieving (`Retrieving data...`), loaded (adapter `pillText`), failed (`Failed to get data!`, danger tone), stale (last `pillText`, warning tone); activation returns the dialog-open action in loaded/failed/stale and nothing while retrieving (spec FR-003, contracts/gui-surface.md).
- [X] T014 [P] [US1] Add the failing target/runtime tests in `tests/unit/gui/controller-runtime.test.ts`: target derived from `TargetSource` doubles (`data-model.md` §3 `ActiveTarget`: routed session `providerId`/`modelId`, composer override); unsupported provider → no controller, zero status requests, zero timers (spec FR-009); every target change disposes the previous controller — in-flight aborted, timers cancelled, late outcomes ignored, no snapshot reuse; two windows modeled by two independent runtime instances reading the same options (spec FR-016); single-flight schedule: immediate first retrieval, periodic per the configured interval, at most one attempt in flight, next schedule measured from completion (spec FR-005).
- [X] T015 [P] [US1] Add the failing dialog-render tests in `tests/unit/gui/dialog.test.ts`: loaded body = adapter title + `detailText`; failed = `Subscription data unavailable` + safe message; stale = retained `detailText` + error reason + `Last successful update: <time>` (data-model.md §5; spec FR-004); the `Refresh` control freezes content and shows `Refreshing...` while in flight; close paths delegate to the host (`DialogPort.Close`/dismiss) with no plugin-side focus work (contracts/gui-surface.md).
- [X] T016 [P] [US1] Port the fixed English strings into `src/gui/i18n/en.ts` byte-identical to the current release (README.md provider/state tables are the canonical baseline; SC-006): pill labels, dialog titles/bodies, `Last successful update` template (spec FR-003/FR-004/FR-008).

### Implementation for User Story 1

- [X] T017 [US1] Implement `src/gui/status-client.ts` (make T012 pass): `ProviderStatusClient` over `StatusPort` — cached catalog from `listProviders`, `fetchStatus` with core decoders, generic failure mapping; no secrets, no direct HTTP (FR-008/FR-010). (depends on T008, T009, T012)
- [X] T018 [US1] Implement `src/gui/target.ts` (make T014 pass): observe `TargetSource` signals, keyed disposal/recreate per target (`ActiveTarget`, FR-016 per window), catalog gate for unsupported providers. (depends on T009, T013, T014)
- [X] T019 [US1] Implement `src/gui/pill.ts` (make T013 pass): `SubscriptionState` → `ComposerPillView` projection (data-model.md §5), synchronous, no awaits; verify the icon names (`status`, `circle-x`, `circle-exclamation`) against the host `IconName` set and record any substitution in this file's Notes (research §R12). (depends on T013, T016)
- [X] T020 [US1] Implement `src/gui/dialog.ts` (make T015 pass): dialog render per data-model.md §7 `DialogData` (`{reason}`), live snapshot reads for in-place updates, Refresh control busy semantics. (depends on T015, T016)
- [X] T021 [US1] Implement the composition root `src/gui/init.ts` (`plugin.defineWindow`): register `AddComposerPill` (id `limits`, synchronous `show` reading the snapshot, `Refresh()` after every state/target change), `AddDialog` (id `details`); read `refreshIntervalSeconds` via `OptionsPort` at setup (data-model.md §2, silent 180 normalization); wire controller + scheduler + status client; side effects start here only (constitution Architecture Standards; plan §R5–R7). (depends on T010, T017–T020)
- [X] T022 [US1] Validate the MVP: `bun run verify` green (both tsconfigs, lint, depcruise, tests, gui emit); then quickstart.md §Install and §Scenario matrix steps 1–3 against Desktop 2.6.0 — record outcomes (SC-001, SC-003 no legacy warnings, SC-005) in quickstart.md's success checklist. (depends on T021)

**Checkpoint**: MVP — the pill, dialog, and refresh work end-to-end on Desktop 2.6.0 with zero legacy warnings. US2–US4 can proceed independently.

---

## Phase 4: User Story 2 — Configuration survives upgrades (Priority: P1)

**Goal**: A fresh-2.6.0 user's configured interval (opencode.json(c) option) drives the cadence, survives a plugin update, missing/invalid values silently normalize to 180 s, and the package documentation states the configuration model and the 2.5.1 policy (spec US2, FR-005/FR-006/FR-007, FR-015/FR-017).

**Independent Test**: Per quickstart.md §Configuration and §Upgrade path: configure `refreshIntervalSeconds: 90` → cadence 90; update the plugin → cadence unchanged, ≥ 3 consecutive runs; remove/invalid option → silent 180; platform statements in README match 2.6.0 with the 0.5.x pin path and the options model documented.

### Tests for User Story 2

- [X] T023 [P] [US2] Add the failing options-validation tests in `tests/unit/gui/options.test.ts` over `OptionsPort` doubles: accepted whole seconds 30–3600 (boundaries included); missing, string, decimal, negative, zero, and out-of-range values silently normalize to 180 (`data-model.md` §2 `ConfiguredInterval` domain; spec FR-006) with no error surfaced anywhere; the normalized value feeds the schedule (spec FR-005).

### Implementation for User Story 2

- [X] T024 [US2] Implement the options wiring in `src/gui/init.ts` (make T023 pass): read `refreshIntervalSeconds` from `ctx.options` through `OptionsPort` at setup, normalize via the ported core rules, and pass the resulting constant to the scheduler — no persistence, no settings page (FR-005/FR-006/FR-007, research §R7). (depends on T009, T023)
- [X] T025 [US2] Update the platform documentation per FR-015/FR-017 and the options model: `README.md` and `README.ru.md` — supported platform `OpenCode Desktop 2.6.0` (Install/update/remove §, Development §), the configuration model (`refreshIntervalSeconds` option, accepted domain, silent normalization, restart-to-apply, 0.5.x stored customizations not carried), the 2.5.1 policy (stay on published `0.5.x`, pinned install) and the unsupported-install statement; re-verify the `Store.global`-after-removal note against the options model and restate it. (depends on nothing; can run in parallel with T024)
- [X] T026 [US2] Validate: quickstart.md §Configuration and §Upgrade path on Desktop 2.6.0 — configured 90 s cadence retained across plugin update in ≥ 3 consecutive runs; missing/invalid option silently 180 (SC-004); record outcomes in the quickstart success checklist. (depends on T024, T025, T022)

**Checkpoint**: US1 + US2 both work independently: full pill function plus user-owned configuration and honest documentation.

---

## Phase 5: User Story 3 — Provider behavior unchanged on the new app version (Priority: P2)

**Goal**: Every provider display/failure message on 2.6.0 is byte-identical to the current release (time-dependent templates aside), unsupported providers stay hidden with zero requests, and secrets never surface (spec US3, FR-008–FR-010, SC-002/SC-006).

**Independent Test**: Per quickstart.md §Scenario matrix steps 1–5: run the fixture matrix through every mode and provider id, compare pill/dialog texts against the README tables, and confirm the `secret` fixture option never appears in UI, RPC output, errors, or logs.

- [X] T027 [US3] Parity audit of the ported strings and projections: diff `src/gui/i18n/en.ts` and the `src/gui/pill.ts`/`src/gui/dialog.ts` rendered templates against README.md's provider tables and state table (canonical baseline, contracts/gui-surface.md "Strings"); confirm the SC-006 time-dependent rule is implemented as template-identity; record the audit result (or diffs to fix) in this file's Notes. No provider adapter changes are permitted (FR-008 — `src/providers/` must show no diff). (depends on T019, T020)
- [X] T028 [US3] Validate: quickstart.md §Scenario matrix steps 1–5 with the fixture plugin (`bun run fixtures:build` from T011) — all modes, unsupported-provider hiding (zero requests), secrets check; record outcomes (SC-002, SC-006, FR-009/FR-010) in the quickstart success checklist. (depends on T027)

**Checkpoint**: Parity verified — the compatibility update changed no provider-facing behavior.

---

## Phase 6: User Story 4 — Lifecycle operations behave as documented on 2.6.0 (Priority: P3)

**Goal**: add/update/remove keep their documented outcomes on Desktop 2.6.0: both halves activate, update keeps user configuration and exactly one pill/schedule per window, removal leaves nothing behind (spec US4, FR-011, FR-015/FR-016).

**Independent Test**: Per quickstart.md §Lifecycle: `bun run lifecycle:check opencode-limits-pill` against `opencode2` 2.6.0, then the manual add → update → remove → reinstall sequence.

- [X] T029 [US4] Update `scripts/check-package.ts` for the new packaging: require `dist/gui/plugin.toml`, `dist/gui/init.js`, and the emitted i18n module in the tarball; FAIL if `dist/gui-experimental.cjs` (or any legacy bundle) reappears (FR-002, contracts/plugin-manifest.md resolution); FAIL on `PluginManifest.version` (data-model.md §1) diverging from `package.json` version; keep the existing guards (`src/server/index.ts`, `src/rpc.ts`, built-in adapters; reject `tests/`, `specs/`, `scripts/`, `.specify/`, fixtures). (depends on T007, T021)
- [X] T030 [US4] Validate the lifecycle per quickstart.md §Lifecycle: `bun run lifecycle:check opencode-limits-pill` against `opencode2` 2.6.0 and the manual add → update (configured interval retained, one pill/one schedule per open window) → remove (no pill, dialog, timer, in-flight request) → reinstall sequence; record outcomes (SC-004, FR-011, FR-016) in the quickstart success checklist. (depends on T029, T026)

**Checkpoint**: All four user stories independently functional on Desktop 2.6.0.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Guardrails, documentation, and the final verification pass.

- [X] T031 [P] Update `.dependency-cruiser.cjs` for the new module boundary: `src/gui` may import only `src/core` and its own files (plus ambient host globals — no `solid-js`, no `@opencode/*` runtime imports, no Node builtins; contracts/gui-surface.md); keep `core` framework-free, `gui ↛ server/providers`, `server ↛ gui`, `rpc.ts` implementation-free; run `bun run depcruise` and make it pass.
- [X] T032 [P] Update the architecture documentation for the new runtime: `README.md` + `README.ru.md` Architecture/Local testing sections (Psychoscript window half at `src/gui` → emitted `dist/gui/`, `./gui-experimental` export, fixture usage), rewrite `src/gui/README.md` for the window-half module, refresh the README Verification state with this feature's recorded outcomes (FR-017).
- [X] T033 [P] Rebuild and confirm the package guard: `bun run fixtures:build` then `bun run pack:check` — tarball contains `src/server/index.ts`, `src/rpc.ts`, adapters, `dist/gui/plugin.toml`, `dist/gui/init.js`; no legacy bundle, no tests/specs/scripts leakage (T029 guards).
- [X] T034 Run the final gates and record verification: `bun run verify` green end-to-end; complete quickstart.md's success checklist (SC-001–SC-006); summarize results in README.md Verification state and this file's Notes.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — start immediately; T002 precedes T003 (same file); T004 is parallel-safe.
- **Foundational (Phase 2)**: depends on Phase 1; T005 must precede T007 (type-check surface), T006 precedes T007 (manifest copied by the pipeline); T008–T011 are parallel-safe among themselves. **BLOCKS all user stories.**
- **User Stories (Phase 3–6)**: all depend on Phase 2 completion; US1 first (MVP). US2's T025 (docs) can run in parallel with US1 implementation; US3 depends on US1's rendered surfaces (T019, T020) and the fixture (T011); US4's T029 depends on the emit pipeline and composition root.
- **Polish (Phase 7)**: depends on all user stories being complete.

### Within Each User Story

- Tests first (T012–T016, T023) — written to FAIL, then made to pass by the implementation tasks in the same phase.
- Ports → clients/targets → projections → composition root (T017→T018→T019→T020→T021).
- Validation tasks (T022, T026, T028, T030) close each story against quickstart.md and record outcomes.

### Parallel Opportunities

- Phase 1: T002, T004 in parallel (T003 follows T002 on the same file).
- Phase 2: T008, T009, T010, T011 in parallel after T005–T007.
- US1 tests: T012–T016 all parallel (distinct files).
- Cross-story: T025 (docs) any time after Phase 2; US3 audit after US1 surfaces exist; US4 packaging after the pipeline exists.

---

## Parallel Example: User Story 1

```bash
# Launch all US1 tests together (distinct files, all failing initially):
Task: "status-client tests in tests/unit/gui/status-client.test.ts"
Task: "pill projection tests in tests/unit/gui/pill.test.ts"
Task: "target/runtime tests in tests/unit/gui/controller-runtime.test.ts"
Task: "dialog render tests in tests/unit/gui/dialog.test.ts"
Task: "strings port in src/gui/i18n/en.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 (Setup) → Phase 2 (Foundational, CRITICAL).
2. Phase 3 (US1): tests → implementation → `bun run verify` → quickstart §Install/Scenario 1–3.
3. **STOP and VALIDATE**: the pill works on Desktop 2.6.0 with zero legacy warnings — the motivating scenario is closed (spec US1).

### Incremental Delivery

1. MVP (US1) → demo-able on 2.6.0.
2. +US2: options-based configuration + honest docs → the configuration path is closed.
3. +US3: parity matrix verified → provider-facing behavior proven frozen.
4. +US4: lifecycle + packaging guards → release-ready.
5. Polish: guardrails, architecture docs, final gates.

### Parallel Team Strategy

With multiple developers: one owns the window-half runtime (US1), one owns options/docs (US2) after the ports land, one owns the fixture + parity (US3) after the pipeline lands. US4 packaging starts once `dist/gui` emission is stable.

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks.
- [Story] label maps the task to its user story; setup, foundational, and polish tasks carry none.
- Tests fail first, then pass — commit per task or logical group.
- T001 records the pre-change baseline here: **2026-12-17, `bun run verify` green on the unmodified
  workspace** — typecheck, Biome, dependency-cruiser (52 modules / 94 dependencies, no violations),
  Vitest 45 files / **517 tests passed**, `vite build` ok. Suites pinning unchanged behavior:
  `tests/contract/`, `tests/unit/core/`, `tests/unit/server/`, `tests/unit/providers/`
  (FR-008 parity).
- T019 icon names: kept as documented (`status`, `circle-x`, `circle-exclamation`); the
  substitution check against the live host `IconName` set is part of the Desktop 2.6.0
  validation pass (T022) — record any substitution here.
- T027 parity audit (2026-12-17): all 9 window-half strings are byte-identical to the README
  canonical set — `Retrieving data...`, `Failed to get data!`, `Subscription status`,
  `Subscription data unavailable`, `Subscription status (stale)`, `Last successful update: {1}`,
  `Refresh`, `Refreshing...`, `Close`. `src/providers/` shows no diff (FR-008). Pill texts and
  failure messages originate in the unchanged server adapters, so provider-facing parity holds
  by construction; the Desktop matrix pass (T028) confirms end to end.
- T019 records any icon-name substitutions here: none needed — the documented icons
  (`status`, `circle-x`, `circle-exclamation`) render as-is on Desktop 2.6.1 (observed in
  the live pill and failed-state views, 2026-12-17).
- T027 records the parity audit result here: byte-identical (2026-12-17, see T027 note above).
- T022/T026/T028/T030 record the Desktop validation here: passed 2026-12-17 on OpenCode
  Desktop 2.6.1 (auto-updated from 2.6.0 the same day; plugin contract 1.21 unchanged),
  live `zai-coding-plan` provider — pill states and live data, dialog with the full
  breakdown, no legacy-format warnings in the host log (SC-003), quickstart success
  checklist SC-001–SC-006 all checked. Post-convergence fixes T035–T037 (fixture runtime
  repair, README scripts paragraph, contract shim) are implemented and covered by the same
  green gates (`verify` 481 tests, `pack:check`, `fixtures:build`).
- T034 final gates (2026-12-17): `bun run verify` green end-to-end (typecheck ×2, Biome,
  dependency-cruiser 52 modules / 93 dependencies — no violations, Vitest 481 tests,
  Psychoscript emit), `pack:check` PASS (65 tarball files), `fixtures:build` OK.
- Manual Desktop validation steps live in quickstart.md; record outcomes in its success checklist and echo the summary into README's Verification state (FR-017).
- The refresh interval is user-owned opencode.json(c) configuration (Clarifications 2026-12-17): it survives upgrades/updates by construction; 0.5.x stored customizations are not carried over (documented, FR-007).

## Phase 8: Convergence

> Appended by /speckit.converge (2026-12-17): gaps found by assessing the implemented tree
> against spec.md/plan.md/tasks.md. Ordered HIGH first. Existing unchecked validation tasks
> (T022, T026, T028, T030, T034) stay as-is — these items are NEW work they depend on.

- [X] T035 Repair the manual-validation fixture for the Psychoscript runtime per FR-012 (missing): `tests/fixtures/plugin/plugin.toml` — `entry` `"init.js"` → `"gui/init.js"` (the emitted file lives under `gui/`) and add `capabilities = ["server-write"]` (its window half calls `Server.RpcAsync`, privileged since contract 1.20); `tests/fixtures/plugin/gui/init.js` — obtain the host library via `require("@opencode/plugin")` instead of the bare `plugin` global (ReferenceError on load), unwrap the `{"output": …}` RPC envelope before reading `result` (`ServerResponse.json` is the raw body), and render the dialog body as one `ui.text` per line without the non-contract `scrollY` container prop (single multiline node and the collapsed scroll container each draw only the first line). Mirror of the production fixes recorded in contracts/plugin-manifest.md, contracts/status-rpc.md, contracts/gui-surface.md. (HIGH)
- [X] T036 Correct the stale Scripts paragraph in `README.md` (~line 408): `pack:check` does not require `dist/gui-experimental.cjs` — it requires `dist/gui/plugin.toml` (and the emitted window half) and FAILS if the legacy `.cjs` bundle reappears (FR-002, FR-017, scripts/check-package.ts). Check `README.ru.md` for the same sentence. (MEDIUM)
- [X] T037 Align `src/gui/contract.d.ts` ambient declarations with the real host surface: drop or re-comment the `declare const plugin` / `declare const ui` globals (they do not exist in the Psychoscript VM — `ReferenceError: Unknown identifier 'plugin'`), keeping the `require("@opencode/plugin")` / `require("@opencode/ui")` declarations as the documented access path (contracts/plugin-manifest.md, observed 2026-12-17). (LOW)
