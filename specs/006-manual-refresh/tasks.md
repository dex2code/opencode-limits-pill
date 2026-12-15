---
description: "Task list for Manual Refresh of Subscription Data"
---

# Tasks: Manual Refresh of Subscription Data

**Input**: Design documents from `/specs/006-manual-refresh/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/manual-refresh.md](./contracts/manual-refresh.md), [quickstart.md](./quickstart.md)

**Tests**: Tests are included because the project constitution requires automated tests for every module's public contract, the plan's Technical Context names the suites to extend, and `quickstart.md` gates implementation on `bun run verify`. The specification does not mandate TDD; tasks are nevertheless ordered test-first within each phase.

**Organization**: Tasks are grouped by user story. The retrieval path is deliberately shared (FR-011: manual and scheduled refresh run the same `#fetch` through the same transitions), so the entire state-neutral mechanism — controller `refresh()`/`inFlight`, runtime forwarding, dialog footer control, copy — lands in Foundational. User stories differ only in the start state, so each story adds the failing acceptance tests that pin its rows of the outcome matrix (`data-model.md` §4) on top of the shared mechanism.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other tasks in the same batch (different files, no dependency on an incomplete task).
- **[Story]**: User story label (`US1`–`US3`); setup, foundational, and polish tasks have no story label.
- Every task names the exact repository path that it creates or changes.

## Path Conventions

Single package at the repository root: production code in `src/`, tests in `tests/`, feature documentation in `specs/006-manual-refresh/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish the green baseline and record which existing suites pin the behavior this feature must not change (contracts §5 non-changes).

- [X] T001 Run `bun run verify` on the unmodified workspace and record in this file's Notes section: the passing baseline and the list of suites that pin unchanged behavior — `tests/unit/gui/pill.test.ts` (pill projections, FR-014), `tests/unit/gui/interval-change.test.ts` (reschedule semantics), `tests/unit/gui/status-client.test.ts` (retrieval path), and the existing in-flight/schedule cases in `tests/unit/core/subscription-controller.test.ts` that must keep passing as-is.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The shared manual-refresh mechanism every user story consumes: controller action + in-flight flag (research R1/R3), runtime forwarding (R5), details-view footer control (R2/R7), copy.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T002 [P] Add the failing state-neutral controller battery in `tests/unit/core/subscription-controller.test.ts`: `refresh()` is a no-op before `start()`, after `dispose()`, and while any attempt is in flight (`data-model.md` §3 `RefreshRequest` preconditions, contract I-1); a manual refresh emits **no** state at start and leaves the current state untouched until settle (contract I-2, FR-005); `data-model.md` §2 `InFlightFlag` transitions — `onInFlightChange` fires `true` at attempt start and `false` exactly once at settle, for the initial fetch, a scheduled refresh, and a manual refresh alike (contract I-5); the pending scheduled task is cancelled when `refresh()` starts and the next refresh is scheduled from the attempt's completion (contract I-3, FR-009 — use `ManualScheduler` active-task assertions); disposing during a manual refresh discards the late outcome; an `unsupported` result on manual refresh transitions to `hidden` and stops scheduling (research R6); the `inFlight` getter tracks the flag.
- [X] T003 Implement the controller delta in `src/core/subscription-controller.ts` per `contracts/manual-refresh.md` §1 and the `data-model.md` §2 `InFlightFlag` transitions (true at attempt start, false exactly once at settle, every origin): public `refresh(): void` (guard started/disposed/in-flight, cancel pending timer, run the existing `#fetch`), `get inFlight(): boolean`, `SubscriptionControllerOptions.onInFlightChange?` notified via a `#setInFlight` helper at attempt start and in `#fetch`'s `finally`; outcome handling, transition functions, and the `finally` reschedule stay byte-identical (FR-011, FR-009). TSDoc on every new public member. (depends on T002)
- [X] T004 [P] Add the failing details-dialog tests in `tests/ui/dialog.test.tsx`: with `onRefresh` present the footer renders `Refresh` before `Close` in every openable state (`loaded`/`failed`/`stale` — contract I-9, `data-model.md` §5 footer projection); the button is disabled with label `Refreshing...` while `inFlight` is true and enabled `Refresh` otherwise (contract I-10, `data-model.md` §6 copy keys); clicking calls `onRefresh` exactly once per activation; `Close` keeps `autofocus`; body and title are unchanged while `inFlight` (contract I-8 component level); without `onRefresh` the footer renders exactly as today.
- [X] T005 [P] Implement the footer control in `src/gui/dialog.tsx` per `contracts/manual-refresh.md` §3 and the `data-model.md` §5 details-view footer projection (busy control, frozen body): new props `inFlight?: () => boolean` and `onRefresh?: () => void`; render the busy/disabled Refresh control only when `onRefresh` is present; keep `Close` autofocus and the body/title rendering untouched; add `dialog.refresh` = `Refresh` and `dialog.refreshing` = `Refreshing...` to `src/gui/i18n/en.ts` (`data-model.md` §6). No other copy changes. (depends on T004)
- [X] T006 [P] Add the failing wiring tests in `tests/unit/gui/setup.test.ts` and `tests/unit/gui/dialog-lifecycle.test.ts`: `SubscriptionRuntime.refresh()` forwards to the active controller and is a no-op without a target (contract I-7); `onInFlightChange` is forwarded generation-guarded and the runtime re-emits `false` when the controller is replaced or disposed (contract I-6, FR-008); `DialogLifecycle`'s render callback receives the `{ inFlight, refresh }` controls; the dialog stays open with unchanged content through an in-flight attempt because the state never stops being openable (contract I-8).
- [X] T007 Implement the composition wiring in `src/gui/setup.ts` per `contracts/manual-refresh.md` §2/§3: `SubscriptionRuntimeOptions.onInFlightChange` + `refresh()` forwarding with generation guard and `false` re-emission on replacement; an `inFlight` signal in `setup`; the `DialogLifecycleOptions.render` signature extended with the `DialogRefreshControls` argument (`data-model.md` §3 `RefreshRequest` path; the forwarded flag follows `data-model.md` §2 `InFlightFlag`); pass `inFlight`/`onRefresh` into `DetailsDialog` from the render callback. `projectPill` and every pill projection stay untouched (FR-014). (depends on T002, T003, T005, T006)

**Checkpoint**: The state-neutral mechanism is complete and green: a manual attempt can be triggered for any openable state, the display is frozen while it runs, and the schedule restarts from completion. User story work can begin.

---

## Phase 3: User Story 1 — Retry after a total retrieval failure (Priority: P1) 🎯 MVP

**Goal**: From the failure state (no data ever received), one click on the details-view `Refresh` control starts an immediate attempt: busy only on the control, display frozen; success switches the pill to the normal data display with the failure indication gone; failure keeps the failure display with the latest error (spec US1, FR-001, FR-006, FR-007).

**Independent Test**: With a controllable failing client, drive the controller from a `failed` state through a manual refresh to both outcomes per `data-model.md` §4 row 1, and drive the composed fixtures from a failed pill through dialog activation to a fresh loaded display; assert the rapid-double-click case starts exactly one attempt.

### Tests for User Story 1

- [X] T008 [P] [US1] Add the failing `failed`-row controller tests in `tests/unit/core/subscription-controller.test.ts` per `data-model.md` §4 row 1: manual refresh from `failed` + success → `loaded` with the fresh pill/detail text and a new `lastSuccessAt` (FR-006); manual refresh from `failed` + failure → `failed` with `error` replaced by the latest attempt's detail (FR-007); a second `refresh()` while the first attempt is in flight leaves exactly one request and one outcome (spec US1 acceptance 4, contract I-1).
- [X] T009 [P] [US1] Add the failing failed-state journey tests in `tests/unit/gui/setup-integration.test.ts` and `tests/ui/dialog.test.tsx`: failure pill → details view shows the error body + Refresh control; activating refresh freezes body and pill during the attempt (spec US1 acceptance 1, FR-005/FR-013); success renders the normal loaded display with the failure indication gone (acceptance 2); failure keeps the failure display and surfaces the latest error (acceptance 3); closing the view mid-attempt leaves the pill's appearance untouched until the outcome arrives (FR-014, spec Clarifications Q2).

### Implementation for User Story 1

- [X] T010 [US1] Satisfy the US1 checkpoint: run `bun vitest run tests/unit/core/subscription-controller.test.ts tests/unit/gui/setup-integration.test.ts tests/ui/dialog.test.tsx` and drive the composed fixture flow from a failed pill to a loaded display; the Foundational mechanism (T003/T005/T007) must already deliver the full flow — fix only revealed composition gaps in `src/gui/setup.ts`, `src/core/subscription-controller.ts`, or `src/gui/dialog.tsx` without altering the contracts. (depends on T007, T008, T009)

**Checkpoint**: User Story 1 is independently functional end to end: the failure pill is recoverable by one click, with the frozen display and single-attempt guarantees holding.

---

## Phase 4: User Story 2 — Refresh while retained data is displayed (Priority: P1)

**Goal**: From the stale state (retained data + failure indication), the same control starts an immediate attempt: retained data stays visible, success replaces it and removes the indications with an updated `lastSuccessAt`, failure keeps the retained data with the latest error (spec US2, FR-002, FR-006, FR-007).

**Independent Test**: Drive the controller from a `stale` state through manual success/failure per `data-model.md` §4 row 2, and drive the composed fixtures from a stale pill through the dialog: retained data visible during the attempt, indications cleared on success, retained on failure.

### Tests for User Story 2

- [X] T011 [P] [US2] Add the failing `stale`-row controller tests in `tests/unit/core/subscription-controller.test.ts` per `data-model.md` §4 row 2: manual refresh from `stale` + success → `loaded` with fresh text, a new `lastSuccessAt`, and no error field (FR-006); manual refresh from `stale` + failure → `stale` with `pillText`/`detailText`/`detailTitle`/`lastSuccessAt` retained and `error` replaced by the latest attempt (FR-007); retained snapshot untouched while the attempt is in flight (FR-005).
- [X] T012 [P] [US2] Add the failing stale-state journey tests in `tests/unit/gui/setup-integration.test.ts` and `tests/ui/dialog.test.tsx`: stale pill → details view shows data + error + last-success note; during the attempt the retained data and note stay visible (spec US2 acceptance 1, FR-013); success clears the stale/failure indications and the note's time corresponds to the new retrieval (acceptance 2); failure keeps the retained data and shows the latest error (acceptance 3); repeat activation during the attempt starts nothing (acceptance 4).

### Implementation for User Story 2

- [X] T013 [US2] Satisfy the US2 checkpoint: run `bun vitest run tests/unit/core/subscription-controller.test.ts tests/unit/gui/setup-integration.test.ts tests/ui/dialog.test.tsx` and verify the stale journey end to end through the composed fixtures; fix only revealed composition gaps in `src/gui/setup.ts`, `src/core/subscription-controller.ts`, or `src/gui/dialog.tsx` without altering the contracts. (depends on T007, T011, T012)

**Checkpoint**: User Stories 1 AND 2 are independently functional: the two motivating error situations are both recoverable on demand with the frozen-display guarantees.

---

## Phase 5: User Story 3 — Refresh healthy data on demand (Priority: P2)

**Goal**: From the loaded state, the same control forces an immediate update: current data stays visible during the attempt, success replaces it with a new `lastSuccessAt`, failure turns the display into retained-data-with-error exactly like a failed scheduled refresh (spec US3, FR-012, FR-007, FR-011).

**Independent Test**: Drive the controller from a `loaded` state through manual success/failure per `data-model.md` §4 row 3, and drive the composed fixtures from a loaded pill: display preserved during the attempt, replaced on success, converted to the stale display on failure.

### Tests for User Story 3

- [X] T014 [P] [US3] Add the failing `loaded`-row controller tests in `tests/unit/core/subscription-controller.test.ts` per `data-model.md` §4 row 3: manual refresh from `loaded` + success → `loaded` with fresh text and a new `lastSuccessAt` (FR-006); manual refresh from `loaded` + failure → `stale` retaining the previously loaded text/title/time with the new error — identical to the state after a failed scheduled refresh (FR-007, FR-011).
- [X] T015 [P] [US3] Add the failing loaded-state journey tests in `tests/unit/gui/setup-integration.test.ts`: loaded pill → activating refresh keeps the current data visible with only the control busy (spec US3 acceptance 1); success replaces the displayed data and updates the time (acceptance 2); failure produces the retained-data-with-error display, and the pill's projection equals the one after a failed scheduled refresh for the same snapshot (acceptance 3, FR-011/FR-014).

### Implementation for User Story 3

- [X] T016 [US3] Satisfy the US3 checkpoint: run `bun vitest run tests/unit/core/subscription-controller.test.ts tests/unit/gui/setup-integration.test.ts` and verify the loaded journey end to end through the composed fixtures; fix only revealed composition gaps in `src/gui/setup.ts`, `src/core/subscription-controller.ts`, or `src/gui/dialog.tsx` without altering the contracts. (depends on T007, T014, T015)

**Checkpoint**: All user stories are independently functional: the refresh control behaves uniformly across `failed`, `stale`, and `loaded` (SC-005).

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation truth, full validation, optional live check, and constitution/contract review.

- [X] T017 [P] Update documentation: `README.md` and `README.ru.md` (describe the manual refresh control and the frozen-display behavior alongside the refresh-interval feature) and `src/gui/README.md` (details-dialog footer table gains the Refresh control with its busy label; composition section notes the in-flight signal, runtime `refresh()` forwarding, and the untouched pill projections per `contracts/manual-refresh.md` §5); remove any claim that refresh is only automatic.
- [X] T018 Run `bun run verify` and `bun run pack:check`; resolve typecheck, Biome, dependency-cruiser, test, and build failures; record the observed results in `specs/006-manual-refresh/quickstart.md`. (depends on T010, T013, T016, T017)
- [X] T019 Run the optional live validation in `specs/006-manual-refresh/quickstart.md` only if real provider credentials are already configured in OpenCode Desktop; walk the stale/failure/pill-frozen/rapid-click steps without copying credentials anywhere; record whether it was performed or skipped in `quickstart.md`. (depends on T018)
- [X] T020 Review the diff against the constitution, `contracts/manual-refresh.md` §5, and the `data-model.md` §5 pill projection (unchanged, FR-014): production changes confined to `src/core/subscription-controller.ts`, `src/gui/setup.ts`, `src/gui/dialog.tsx`, `src/gui/i18n/en.ts`; `src/gui/pill.ts`, `src/rpc.ts`, `src/server/`, `src/providers/` untouched (FR-011/FR-014); no new runtime dependencies; TSDoc on the new public API (Constitution IV); `specs/006-manual-refresh/checklists/requirements.md` untouched; fix violations without weakening contracts. (depends on T018)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 runs immediately; its recorded baseline list guards the unchanged-behavior suites in every later phase.
- **Foundational (Phase 2)**: T002 → T003 (core); T004 → T005 (dialog, independent of core); T006 (wiring tests) then T007, which needs T003 and T005. Blocks every user story.
- **User Story 1 (Phase 3)**: Depends on Foundational; T008/T009 in parallel → T010.
- **User Story 2 (Phase 4)**: Depends on Foundational; T011/T012 in parallel → T013. Independent of US1 (different fixtures/cases; shared test files are edited by separate case groups — land sequentially to avoid conflicts).
- **User Story 3 (Phase 5)**: Depends on Foundational; T014/T015 in parallel → T016. Independent of US1/US2.
- **Polish (Phase 6)**: T017 after the stories; T018 → T019/T020.

### User Story Dependencies

- **US1 (P1)**: MVP; deliverable after Foundational — failed-state retry works end to end.
- **US2 (P1)**: Deliverable after Foundational; no logical dependency on US1 (same mechanism, different start state and fixtures).
- **US3 (P2)**: Deliverable after Foundational; no logical dependency on US1/US2.

### Within Each User Story

- Tests are written and fail before the checkpoint task runs.
- The checkpoint task is the story's only implementation work: the Foundational mechanism must already satisfy the acceptance scenarios; fix only revealed gaps.
- The story checkpoint runs before moving to the next priority.

### Parallel Opportunities

- Foundational: T002 (core tests), T004 (dialog tests), and T006 (wiring tests) are parallel — three disjoint test surfaces; T003, T005, then T007 implement against them.
- Each story: its two test tasks are parallel (different files/case groups); the checkpoint follows both.
- Stories can proceed in parallel once Foundational completes (separate fixture groups), but `tests/unit/core/subscription-controller.test.ts` and `tests/unit/gui/setup-integration.test.ts` are shared surfaces — serialize edits or land sequentially (recommended: sequential phases for a single-developer flow).
- Polish: T017 is parallel-safe (docs only); T018–T020 are the final gates.

### Parallel Example: User Story 1

```bash
# Write both failing test groups together:
Task: "failed-row controller tests in tests/unit/core/subscription-controller.test.ts"
Task: "failed-state journey tests in tests/unit/gui/setup-integration.test.ts and tests/ui/dialog.test.tsx"
```

---

## Data-Model Field Coverage

Every constrained model in `data-model.md` is cited by at least one implementing task.

| Constrained model | Implementing task(s) |
|-------------------|----------------------|
| §2 `InFlightFlag` (single attempt, true→false exactly once) | T002, T003, T006, T007 |
| §3 `RefreshRequest` (preconditions, frozen content, schedule restart) | T002, T003, T007 |
| §4 outcome matrix row `failed` | T008, T009, T010 |
| §4 outcome matrix row `stale` | T011, T012, T013 |
| §4 outcome matrix row `loaded` | T014, T015, T016 |
| §5 details-view footer projection (busy control, frozen body) | T004, T005 |
| §5 pill projection unchanged (FR-014) | T009, T015, T020 |
| §6 copy keys `dialog.refresh` / `dialog.refreshing` | T005 |

## Implementation Strategy

### MVP First (User Story 1 Only)

1. T001 baseline → T002–T007 shared mechanism.
2. T008–T010 failed-state retry.
3. **STOP and VALIDATE**: failure pill recovers to fresh data with one click; display frozen during the attempt; single attempt per activation.

### Incremental Delivery

1. Foundational + US1 → failed-state retry (MVP).
2. US2 → stale-state recovery with retained data.
3. US3 → on-demand refresh of healthy data; uniform control (SC-005).
4. Polish → docs truthful, `bun run verify`/`pack:check` green, review recorded.

## Notes

- T001 baseline evidence (2026-12-15): `bun run verify` green before the change — typecheck, Biome,
  dependency-cruiser, 45 test files / 483 tests, build. Unchanged-behavior suites this feature must
  keep passing as-is: `tests/unit/gui/pill.test.ts`, `tests/unit/gui/interval-change.test.ts`,
  `tests/unit/gui/status-client.test.ts`, and the pre-existing cases in
  `tests/unit/core/subscription-controller.test.ts`.

- [P] tasks = different files or no dependency on an incomplete task; `tests/unit/core/subscription-controller.test.ts` and `tests/unit/gui/setup-integration.test.ts` are single-file surfaces shared by the stories, so their story tasks stay sequential in a single-developer flow.
- The mechanism is intentionally built once in Foundational (FR-011 forbids origin-specific paths); stories 2 and 3 add only behavior-pinning tests — if a story checkpoint reveals missing production behavior, the fix belongs in the Foundational units, not in a new parallel path.
- Existing suites recorded at T001 must pass as-is throughout; any failure there signals an unintended contract break (quickstart outcome 4).
- Commit after each task or logical group; stop at any checkpoint to validate the story independently.
