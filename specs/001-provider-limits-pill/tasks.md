---
description: "Task list for the provider-aware subscription limits pill"
---

# Tasks: Provider-Aware Subscription Limits Pill

**Input**: Design documents from `/specs/001-provider-limits-pill/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Tests are included because the project constitution requires automated tests for every module's public contract and `quickstart.md` defines `bun run verify` as running unit, contract, and UI tests. The feature specification does not mandate TDD; tasks are nevertheless ordered test-first within each story.

**Organization**: Tasks are grouped by user story so each story has an independent implementation and validation checkpoint.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other tasks in the same batch (different files, no dependency on an incomplete task).
- **[Story]**: User story label (`US1`–`US4`); setup, foundational, and polish tasks have no story label.
- Every task names the exact repository path that it creates or changes.

## Path Conventions

Single package at the repository root: production code in `src/`, tests and fixtures in `tests/`, build scripts in `scripts/`, and feature documentation in `specs/001-provider-limits-pill/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the package and quality tooling that every later phase uses.

- [X] T001 Create `package.json` for `opencode-limits-pill` with exports `.` → `src/server/index.ts`, `./rpc` → `src/rpc.ts`, `./gui-experimental` → `dist/gui-experimental.cjs`; add `files`, `type`, pinned dependencies and devDependencies, `build`, `typecheck`, `lint`, `test`, `depcruise`, `verify`, `fixtures:build`, `pack:check`, and `lifecycle:check` scripts; set Node.js `>=22.12` and Bun `1.4.5` metadata in `package.json`
- [X] T002 [P] Add strict TypeScript settings and Biome 2.6.11 formatting/lint rules in `tsconfig.json` and `biome.json`
- [X] T003 [P] Configure the Vite 7 GUI CommonJS build, Vitest 5 jsdom environment, and dependency-cruiser module-boundary rules in `vite.config.ts`, `vitest.config.ts`, and `.dependency-cruiser.cjs`
- [X] T004 [P] Add repository hygiene files for generated output, dependencies, fixture packages, and the MIT license in `.gitignore` and `LICENSE`
- [X] T005 Install the pinned dependencies and create the lockfile in `bun.lock` from `package.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared adapter contract, registry, RPC contract, status service, and test fixture that every user story uses.

**Critical**: No user story work starts until this phase completes.

- [X] T006 Implement the adapter contract and error types in `src/core/provider-adapter.ts`, `src/core/errors.ts`, and `src/core/index.ts`; enforce the exact provider identity, non-empty plain-text output rules, and the single-line `pillText` rule from `data-model.md` (`ProviderAdapter.providerID`, `ProviderStatusPayload.pillText`, `ProviderStatusPayload.detailText`, `ErrorDetail.message`, `ErrorDetail.code`)
- [X] T007 [P] Add failing core tests for duplicate-safe registration, settings validation, status decoding, and single-line `pillText` rejection in `tests/unit/core/provider-registry.test.ts`, `tests/unit/core/settings.test.ts`, and `tests/unit/core/provider-status.test.ts`
- [X] T008 Implement the duplicate-safe adapter registry and GUI catalog type in `src/core/provider-registry.ts`; re-export `ProviderRegistry` and `ProviderCatalog` from `src/core/index.ts`; the first adapter for an ID stays active and unknown IDs stay absent (`data-model.md` `ProviderRegistry`, `ProviderCatalog`)
- [X] T009 Implement the canonical `ProviderStatusResult` type, non-empty text validation and single-line `pillText` validation, runtime decoding, and the `ProviderStatusClient` port in `src/core/provider-status.ts`; re-export `ProviderStatusResult` and `ProviderStatusClient` from `src/core/index.ts`; import `ErrorDetail` from `src/core/errors.ts` and do not redeclare it (`data-model.md` `ProviderStatusResult.status`, `ProviderStatusResult.pillText`, `ProviderStatusResult.detailText`, `ProviderStatusResult.error`)
- [X] T010 Implement refresh settings parsing, the 180-second default, whole-second 30–3600 validation, and invalid-value normalization in `src/core/settings.ts`; re-export `RefreshSettings` and the validation helpers from `src/core/index.ts` (`data-model.md` `RefreshSettings.refreshIntervalSeconds`)
- [X] T011 Define the typed `StatusRpc` JSON Schemas in `src/rpc.ts`; import or re-export the canonical `ProviderStatusResult` and `ErrorDetail` from `src/core` and do not redeclare them (`data-model.md` `ListProvidersOutput.providerIDs`, `ProviderStatusResult.status`)
- [X] T012 [P] Add failing server tests for adapter lookup, safe error mapping, `listProviders`, `fetchStatus`, unsupported providers, single-line `pillText` rejection, abort propagation, and no logging of adapter text or error details in `tests/unit/server/status-service.test.ts` and `tests/unit/server/plugin.test.ts`
- [X] T013 Implement `StatusService` with adapter lookup, empty-text and single-line `pillText` rejection, abort propagation, safe user-facing error mapping, and no logging of adapter text or error details in `src/server/status-service.ts` (`data-model.md` `ProviderStatusResult.status`, `ProviderStatusResult.error`, `ErrorDetail.message`)
- [X] T014 Implement `createServerPlugin({ id, adapters })`, wire both RPC handlers, and compose the empty production adapter list in `src/server/plugin.ts`, `src/server/index.ts`, and `src/providers/index.ts`
- [X] T015 [P] Create the configurable non-production adapter with `success`, `fail`, `slow`, `fail-once`, and `fail-after-success` modes; define `fail-once` as first-attempt failure then success and `fail-after-success` as first-success, second-attempt failure, then success; record each fetch attempt and expose a test-only `attemptCount()` accessor in `tests/fixtures/test-adapter.ts`
- [X] T016 Add the shared adapter contract suite and bind it to the fixture in `tests/contract/adapter-suite.ts` and `tests/contract/provider-adapter.test.ts`, covering success, expected failure, abort, secret leakage, determinism, and single-line `pillText`; add `tests/unit/providers/extensibility.test.ts` to prove that a second adapter needs only its module and one registration entry with no core, GUI, server, or RPC changes

**Checkpoint**: The core contracts, RPC contract, server service, and fixture adapter are ready. User stories can start.

---

## Phase 3: User Story 1 — See subscription status for the active provider (Priority: P1) — MVP

**Goal**: Show the correct pill state for the routed session's supported provider, hide it for unknown providers or missing targets, start a fresh retrieval on every target change, keep a default 180-second refresh, and retain last-good data as stale after a periodic failure.

**Independent Test**: Register the fixture adapter with fixed text and controllable failure; open a session whose model belongs to that provider. Verify `Retrieving data...` → fixture text, first-failure `Failed to get data!`, unsupported-provider hiding, target changes starting a fresh retrieval, stale retention after a failure, and stale recovery. No live provider API is needed.

### Tests for User Story 1

- [X] T017 [P] [US1] Add failing controller tests for initial retrieval, loaded, first failure, failed retries, stale-after-success, stale recovery, target disposal, late-response rejection, single-flight, and the default 180-second schedule in `tests/unit/core/subscription-controller.test.ts`
- [X] T018 [P] [US1] Add failing pill projection tests for hidden, retrieving, loaded, failed, and stale states, exact fixed labels, one-line truncation, and the retrieving state having no action in `tests/unit/gui/pill.test.ts`; include the closed matrix rows from `contracts/ui-state.md` that apply to the pill
- [X] T019 [P] [US1] Add failing status client tests for catalog caching, RPC decoding, malformed responses, transport failures, unsupported providers, and aborted requests in `tests/unit/gui/status-client.test.ts`
- [X] T020 [P] [US1] Add failing active-target binding tests for no session/model, unsupported provider, model change within a provider, session change, late results from a previous target, supported provider A → supported provider B, and 100 rapid session/model switches in `tests/unit/gui/setup.test.ts`

### Implementation for User Story 1

- [X] T021 [US1] Implement `SubscriptionState` types and pure transition helpers for `hidden`, `retrieving`, `loaded`, `failed`, and `stale` in `src/core/subscription-state.ts`; re-export `SubscriptionState` and the transition helpers from `src/core/index.ts` (`data-model.md` `SubscriptionState.kind`, `SubscriptionState.pillText`, `SubscriptionState.detailText`, `SubscriptionState.lastSuccessAt`, `SubscriptionState.error`)
- [X] T022 [US1] Implement `SubscriptionController` with injected `ProviderStatusClient`, `Clock` (`now(): number`), `Scheduler` (`after(milliseconds, callback): () => void`), and `IntervalReader` (`(): number`) ports; define `ActiveTarget` and the port interfaces in `src/core/subscription-controller.ts` and re-export `SubscriptionController`, `ActiveTarget`, `Clock`, `Scheduler`, and `IntervalReader` from `src/core/index.ts`; do not import or create `setTimeout`/`clearTimeout` in `src/core`; abort on disposal, discard late results, allow one request in flight, fetch immediately, refresh at 180 seconds by default, and apply the stale/retry transitions (`data-model.md` `ActiveTarget.sessionKey`, `ActiveTarget.providerID`, `ActiveTarget.modelID`, `ActiveTarget.variant`; `SubscriptionState.kind`, `SubscriptionState.pillText`, `SubscriptionState.detailText`, `SubscriptionState.lastSuccessAt`, `SubscriptionState.error`)
- [X] T023 [P] [US1] Implement the RPC-backed catalog cache and status client in `src/gui/status-client.ts`, mapping malformed or failed transport responses to a generic failure and catalog load failure to hidden (`data-model.md` `ProviderCatalog`, `ListProvidersOutput.providerIDs`, `ProviderStatusResult.status`, `ProviderStatusResult.error`)
- [X] T024 [P] [US1] Implement the reactive state-to-`ComposerPillView` mapping in `src/gui/pill.ts` with exact labels `Retrieving data...` and `Failed to get data!`, stale icon/tone/title, and no `run` while retrieving (`data-model.md` `SubscriptionState.kind`, `SubscriptionState.pillText`, `ProviderStatusPayload.pillText`)
- [X] T025 [US1] Implement active-target derivation, keyed controller ownership, `ComposerPill` registration, show/hide behavior, disposal on target change, and the `Clock`, `Scheduler`, and `IntervalReader` implementations injected into the controller in `src/gui/setup.ts`; derive the target from `input.screen.composer.model()` and `ctx.screen.current()` (`data-model.md` `ActiveTarget.sessionKey`, `ActiveTarget.providerID`, `ActiveTarget.modelID`, `ActiveTarget.variant`)
- [X] T026 [US1] Implement the GUI plugin entry, plugin definition, and base English strings for retrieving, failed, and stale states in `src/gui/gui.tsx`, `src/gui/definition.ts`, and `src/gui/i18n/en.ts`
- [X] T027 [US1] Implement the fixture server and generated fixture package in `tests/fixtures/fixture-server.ts`, `scripts/build-fixture.ts`, and the generated `tests/fixtures/plugin/`; the fixture server registers `test-adapter` from plugin options and reuses the production GUI bundle
- [X] T028 [US1] Run `bun run verify`, `bun run fixtures:build`, and the User Story 1 rows of `specs/001-provider-limits-pill/quickstart.md`; record the observed results under a Validation record section in `specs/001-provider-limits-pill/quickstart.md`

**Checkpoint**: User Story 1 is independently functional and is the MVP. The pill appears, renders all five states, refreshes, and discards cross-target state.

---

## Phase 4: User Story 2 — Open expanded subscription details (Priority: P2)

**Goal**: Open the details dialog from loaded, failed, and stale pills; show the correct content, including the fixed failure fallback and stale error reason; keep the dialog open and reactive across refreshes; close on target change; focus the current target's visible pill or the prompt input.

**Independent Test**: Use the fixture adapter with distinct short/detailed text and a controllable error. Activate the pill in loaded, failed, and stale states; confirm that activation during retrieval does nothing; exercise the close control, Escape, and outside click; verify refresh updates and target-change closure.

### Tests for User Story 2

- [X] T029 [P] [US2] Add failing component tests for loaded details, failed error text, the fixed fallback `Subscription data could not be retrieved.`, stale detail plus error plus stale note with the last successful time, long-text wrapping/scrolling, and the close action in `tests/ui/dialog.test.tsx`
- [X] T030 [P] [US2] Add failing dialog lifecycle tests for no dialog while retrieving, opening from loaded/failed/stale by click and Enter/Space, reactive refresh updates, target-change closure, controller-disposal closure, initial dialog focus, focus to the current target's visible pill on every close path (including a supported target change), and `ctx.screen.current()?.composer.focus()` when the pill is hidden in `tests/unit/gui/dialog-lifecycle.test.ts`

### Implementation for User Story 2

- [X] T031 [P] [US2] Implement the presentational `DetailsDialog` with plain-text rendering, the fixed fallback `Subscription data could not be retrieved.`, stale content including the last successful time, a close control with `autofocus`, and long-text wrapping/scrolling in `src/gui/dialog.tsx` (`data-model.md` `SubscriptionState.lastSuccessAt`)
- [X] T032 [P] [US2] Add loaded, failed, and stale activation callbacks to the pill projection while keeping `retrieving` without a `run` callback in `src/gui/pill.ts`
- [X] T033 [US2] Wire `ctx.dialogs.open`, reactive dialog state, close-on-target-change/disposal, and focus handling in `src/gui/setup.ts`: on every close path, focus the current target's visible pill; otherwise call `ctx.screen.current()?.composer.focus()`; the dialog must update in place after a successful refresh
- [X] T034 [P] [US2] Add dialog titles, close label, stale note with the last successful time, and the fixed fallback `Subscription data could not be retrieved.` to `src/gui/i18n/en.ts`
- [X] T035 [US2] Run the User Story 2 rows of `specs/001-provider-limits-pill/quickstart.md`, including Enter/Space activation in loaded/failed/stale, Enter/Space no-op in retrieving, initial dialog focus, focus to the current target's pill after close, focus to a new supported target's pill after a same-session provider/model change, and prompt-input fallback after a session change or an unsupported target change; record the observed results under the Validation record section in `specs/001-provider-limits-pill/quickstart.md`

**Checkpoint**: User Story 2 is functional on top of User Story 1; all pill states open or intentionally suppress the dialog as specified.

---

## Phase 5: User Story 3 — Keep subscription status current (Priority: P3)

**Goal**: Make the refresh interval user-configurable, persisted across restarts and updates, validated before application, and effective without a restart; preserve all refresh guarantees from User Story 1.

**Independent Test**: With a fixture adapter that records refresh attempts, observe the immediate retrieval and the 180-second default. Change the setting to 60, verify the next cycle uses it without restart, reject invalid values, fail a refresh after success and verify stale content plus the error reason, then recover.

### Tests for User Story 3

- [X] T036 [P] [US3] Add failing settings page tests for the 180 default, accepted values, rejected `29`, `0`, `3601`, `1.5`, and empty input, previous-value retention, and inline validation errors in `tests/ui/settings.test.tsx`
- [X] T037 [P] [US3] Add failing interval tests for applying a changed interval without restart, normalizing invalid stored values to 180, completion-to-start scheduling, no overlapping refresh, and no refresh while hidden in `tests/unit/core/refresh-interval.test.ts`
- [X] T038 [P] [US3] Add failing settings persistence tests for the global store default, updates, reload, and update preservation in `tests/unit/gui/settings-store.test.ts`
- [X] T039 [P] [US3] Add failing edge-case tests for changing the interval while the dialog is open, verifying the dialog stays open and the next cycle uses the new interval, in `tests/unit/gui/interval-change.test.ts`

### Implementation for User Story 3

- [X] T040 [P] [US3] Implement the settings page with `SettingsPage`, `SettingsSection`, `SettingsRow`, and a validated `TextInput` draft in `src/gui/settings.tsx`
- [X] T041 [P] [US3] Declare the global `settings` store with default `{ refreshIntervalSeconds: 180 }` in `src/gui/definition.ts` (`data-model.md` `RefreshSettings.refreshIntervalSeconds`)
- [X] T042 [US3] Register the settings page, read and write the global store, validate before writing, keep the previous value on rejection, and inject a live `IntervalReader` into the controller in `src/gui/setup.ts`
- [X] T043 [P] [US3] Update `SubscriptionController` to read the current interval after each fetch and reschedule without restart, while preserving single-flight and disposal behavior in `src/core/subscription-controller.ts` (`data-model.md` `RefreshSettings.refreshIntervalSeconds`)
- [X] T044 [P] [US3] Add settings labels, descriptions, and validation messages to `src/gui/i18n/en.ts`
- [X] T045 [US3] Run the User Story 3 and settings rows of `specs/001-provider-limits-pill/quickstart.md` and record the observed results under the Validation record section in `specs/001-provider-limits-pill/quickstart.md`

**Checkpoint**: User Story 3 is functional; the interval is configurable, validated, persisted, and applied without restart.

---

## Phase 6: User Story 4 — Manage the plugin with native commands (Priority: P4)

**Goal**: Deliver a package that installs, updates, and removes with the native `opencode2 plugin` commands; preserve settings on update and reinstall; leave no runtime surface after removal.

**Independent Test**: On a clean installation, run `opencode2 plugin add opencode-limits-pill`, `opencode2 plugin update opencode-limits-pill`, and `opencode2 plugin remove opencode-limits-pill`. Verify availability, interval preservation across update and reinstall, absence of pill/dialog/refresh after removal, and the 180-second default only when no value was saved.

### Implementation for User Story 4

- [X] T046 [P] [US4] Add `scripts/check-package.ts` and the `pack:check` script to verify exports, the prebuilt CommonJS GUI bundle, required tarball entries, and exclusion of `tests/fixtures/**` and all production adapters
- [X] T047 [P] [US4] Add `scripts/lifecycle-check.sh` to run `add`, `list`, `update`, `list`, `remove`, and `list` against a published or Git/file specifier supplied by environment variable
- [X] T048 [P] [US4] Create `README.md` with install, update, remove, settings persistence, and lifecycle troubleshooting instructions using the exact `opencode2 plugin` commands
- [X] T049 [US4] Run the native lifecycle commands with a Git/file specifier or prerelease registry, including an update while a session is active; verify at most one pill and one refresh schedule; record exact outputs, the removal result, and the `Store.global` retention finding (research D9, accepted by the 2026-12-14 spec amendment) in `specs/001-provider-limits-pill/quickstart.md` and `specs/001-provider-limits-pill/research.md`.
- [X] T050 [US4] Verify that update preserves a non-default interval, including an update with an active session and exactly one pill/refresh schedule, and that a remove/reinstall retains the saved interval (or starts at 180 when none was saved) with the runtime cleanup intact; record the observed results per the amended `specs/001-provider-limits-pill/spec.md` assumption, US4/AC4, and `research.md` D9

**Checkpoint**: User Story 4 is validated; native lifecycle behavior and the D9 limitation are recorded.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, boundary enforcement, and final end-to-end validation across all stories.

- [X] T051 [P] Add module READMEs for `src/core/README.md`, `src/providers/README.md`, `src/server/README.md`, and `src/gui/README.md`, and extend `README.md` with the adapter-extension guide and architecture boundaries
- [X] T052 [P] Add a production guard test in `tests/unit/providers/production-catalog.test.ts` that fails if `src/providers/index.ts` registers a concrete adapter in this stage or if the test fixture enters the production bundle
- [X] T053 Run `bun run verify`, `bun run pack:check`, and `bun run fixtures:build`; resolve typecheck, Biome, dependency-cruiser, test, build, and package-content failures
- [X] T054 Run the full closed state matrix from `specs/001-provider-limits-pill/contracts/ui-state.md` and the settings and lifecycle matrix in `specs/001-provider-limits-pill/quickstart.md`, including the 1-second responsiveness, 100-switch stress, long-text composer bounding box, and 180-second ±5-second interval rows; record the final evidence in the Validation record section
- [X] T055 Review `src/` and the feature documentation against the constitution, dependency-cruiser boundaries, TSDoc coverage on exported APIs, and every contract in `specs/001-provider-limits-pill/contracts/`; fix violations without weakening the contracts
- [X] T056 Final cleanup: remove dead scaffolding and stale documentation, confirm no secrets or provider credentials are present, and confirm the implementation did not modify the reviewer-owned markers in `specs/001-provider-limits-pill/checklists/ux.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately.
- **Foundational (Phase 2)**: Depends on Setup; blocks every user story.
- **User Story 1 (Phase 3)**: Depends on Foundational; no dependency on other stories.
- **User Story 2 (Phase 4)**: Depends on User Story 1 because it opens dialogs from the pill and controller.
- **User Story 3 (Phase 5)**: Depends on User Story 1 for the controller and setup composition.
- **User Story 4 (Phase 6)**: Packaging can start after User Story 1; full lifecycle validation requires User Stories 2 and 3 for dialog and settings behavior.
- **Polish (Phase 7)**: Depends on all desired user stories.

### User Story Dependencies

- **US1 (P1)**: Can start after Foundational; the MVP.
- **US2 (P2)**: Can start after US1; integrates with the pill and controller but is testable independently once US1 exists.
- **US3 (P3)**: Can start after US1; independent of US2 in behavior, but both edit `src/gui/setup.ts` and `src/gui/i18n/en.ts`, so serialize those edits.
- **US4 (P4)**: Can start packaging after US1; acceptance requires the complete plugin from US1–US3.

### Within Each User Story

- Tests are written and fail before the corresponding implementation.
- Core state and contracts precede controllers and GUI bindings.
- Presentation precedes composition wiring.
- The story validation checkpoint runs before the next priority starts.

### Parallel Opportunities

- Setup: `T002`, `T003`, and `T004` can run together after `T001`; `T005` follows `T001`.
- Foundational: `T007` and `T012` can run in parallel after `T006`; `T008`–`T010` are sequential because they share `src/core/index.ts`; `T011` follows `T010`; `T015` can run in parallel with `T013`/`T014`; `T016` follows `T015`; `T013` and `T014` are sequential.
- US1: `T017`–`T020` tests are parallel; `T023` and `T024` can run in parallel after `T021`; `T022`, `T023`, and `T024` must finish before `T025`.
- US2: `T029` and `T030` tests are parallel; `T031`, `T032`, and `T034` can run in parallel; `T033` follows them.
- US3: `T036`–`T039` tests are parallel; `T040`, `T041`, `T043`, and `T044` can run in parallel; `T042` follows `T040`, `T041`, and `T043`.
- US4: `T046`, `T047`, and `T048` can run in parallel; `T049` and `T050` are sequential.
- Polish: `T051` and `T052` can run in parallel; `T053` and `T054` are final gates.

### Parallel Example: User Story 1

```bash
# Write the four failing test suites together:
Task: "Add failing controller tests in tests/unit/core/subscription-controller.test.ts"
Task: "Add failing pill projection tests in tests/unit/gui/pill.test.ts"
Task: "Add failing status client tests in tests/unit/gui/status-client.test.ts"
Task: "Add failing active-target binding tests in tests/unit/gui/setup.test.ts"
```

```bash
# Implement independent modules after the state types exist:
Task: "Implement the RPC-backed status client in src/gui/status-client.ts"
Task: "Implement the pill projection in src/gui/pill.ts"
```

### Parallel Example: User Story 3

```bash
# Write the four test suites together:
Task: "Add settings page tests in tests/ui/settings.test.tsx"
Task: "Add refresh interval tests in tests/unit/core/refresh-interval.test.ts"
Task: "Add settings persistence tests in tests/unit/gui/settings-store.test.ts"
Task: "Add interval-change-while-dialog-open tests in tests/unit/gui/interval-change.test.ts"
```

```bash
# Implement independent files together:
Task: "Implement the settings page in src/gui/settings.tsx"
Task: "Declare the global settings store in src/gui/definition.ts"
Task: "Update the controller interval handling in src/core/subscription-controller.ts"
Task: "Add settings strings in src/gui/i18n/en.ts"
```

---

## Data-Model Field Coverage

Every constrained field in `data-model.md` is cited by at least one implementing task.

| Constrained field | Implementing task |
|-------------------|-------------------|
| `ProviderAdapter.providerID` | T006 |
| `ProviderStatusPayload.pillText` | T006, T024 |
| `ProviderStatusPayload.detailText` | T006 |
| `ErrorDetail.message` | T006, T013 |
| `ErrorDetail.code` | T006 |
| `ProviderRegistry` | T008 |
| `ProviderCatalog` | T008, T023 |
| `ProviderStatusResult.status` | T009, T013 |
| `ProviderStatusResult.pillText` | T009 |
| `ProviderStatusResult.detailText` | T009 |
| `ProviderStatusResult.error` | T009, T013 |
| `ListProvidersOutput.providerIDs` | T011, T023 |
| `ActiveTarget.sessionKey` | T022, T025 |
| `ActiveTarget.providerID` | T022, T025 |
| `ActiveTarget.modelID` | T022, T025 |
| `ActiveTarget.variant` | T022, T025 |
| `SubscriptionState.kind` | T021, T024 |
| `SubscriptionState.pillText` | T021, T024 |
| `SubscriptionState.detailText` | T021 |
| `SubscriptionState.lastSuccessAt` | T021, T031 |
| `SubscriptionState.error` | T021 |
| `RefreshSettings.refreshIntervalSeconds` | T010, T041, T043 |

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Setup (T001–T005).
2. Complete Foundational (T006–T016).
3. Complete User Story 1 (T017–T028).
4. Stop and validate US1 with the fixture adapter and the US1 quickstart rows.
5. Demo the pill states, default refresh, and stale recovery before adding dialogs or settings.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. US1 → pill and status lifecycle → validate → MVP.
3. US2 → details and error dialogs → validate.
4. US3 → configurable and persisted refresh interval → validate.
5. US4 → native lifecycle and package validation → validate.
6. Polish → final quality gates and end-to-end evidence.

### Parallel Team Strategy

After Foundational:

- Developer A owns US1 first, because US2 and US3 depend on its controller and composition.
- Developer B can prepare US2 dialog components and tests while US1 finishes, then integrate.
- Developer C can prepare US3 settings components and tests while US1 finishes, then integrate.
- One owner should serialize `src/core/index.ts`, `src/gui/setup.ts`, and `src/gui/i18n/en.ts` changes across phases.
- US4 packaging work can run alongside US1 after the GUI entry and build config exist.

---

## Notes

- `[P]` marks tasks that touch different files and do not depend on an incomplete task.
- Every user story ends with a validation checkpoint against `specs/001-provider-limits-pill/quickstart.md`.
- The production registry stays empty in this stage; the test adapter lives only under `tests/fixtures/` and must not enter the published package.
- `specs/001-provider-limits-pill/checklists/ux.md` is a reviewer-owned requirements-quality artifact; implementation tasks must not mark its items. The reviewer closed all items on 2026-12-14 before implementation.
- The D9 platform risk was resolved by the 2026-12-14 spec amendment: OpenCode Desktop 2.5.1 retains `Store.global` on removal (research D9).

## Implementation Status

- Completed 2026-12-14: T001–T059.
- Manual Desktop validation (2026-12-14) passed for User Stories 1–3 and T045/T054; see `quickstart.md` §8.
- Closed 2026-12-14: T049 and T050 were completed against the published `opencode-limits-pill@0.1.0` (`opencode2 plugin add`, `plugin update`, `plugin remove`, and a reinstall verified; the maintainer confirmed the running application behaves correctly after the cycle). The earlier Git-specifier failure is recorded in `quickstart.md` §8.
- 2026-12-14 convergence decisions: D9 accepted (OpenCode Desktop 2.5.1 retains `Store.global` on removal; spec assumption, FR-016, SC-009, and US4/AC4 amended); focus requirement amended so a session remount focuses the prompt input while same-session target changes focus the visible pill.

## Phase 8: Convergence

- [X] T057 CRITICAL: Complete the D9 amendment branch of T050 by updating the settings-removal assumption and User Story 4 acceptance scenario 4 in `spec.md` (plus FR-016 and SC-009) to the host's confirmed `Store.global` retention, and record the `opencode2 plugin remove` and store evidence in `research.md` and `quickstart.md`; the release gate is resolved by the approved amendment per `spec.md` Assumptions, US4/AC4, research D9, and T050 (contradicts)
- [X] T058 Amend the focus requirement in `specs/001-provider-limits-pill/spec.md` (FR-020, US2/AC6, US2/AC8, SC-010, Assumptions), `specs/001-provider-limits-pill/data-model.md`, `specs/001-provider-limits-pill/contracts/ui-state.md`, `specs/001-provider-limits-pill/research.md`, and `specs/001-provider-limits-pill/quickstart.md`: a session change remounts the session screen, so focus moves to the prompt input while same-session target changes and other close paths still focus the visible pill; resolved by spec amendment per maintainer decision, no host pill-focus API exists (partial)
- [X] T059 Correct `README.md`'s statement that the host's plugin-store cleanup "is verified" to match `quickstart.md` §8 and research D9: OpenCode Desktop 2.5.1 retains the plugin-scoped store on removal, reinstall keeps the saved interval, and the spec amendment is recorded per README, quickstart §8, and D9 (contradicts)
