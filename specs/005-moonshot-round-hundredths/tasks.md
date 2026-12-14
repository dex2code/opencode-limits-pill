---
description: "Task list for Moonshot Balance Rounded to Hundredths"
---

# Tasks: Moonshot Balance Rounded to Hundredths

**Input**: Design documents from `/specs/005-moonshot-round-hundredths/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/moonshot-rounding.md](./contracts/moonshot-rounding.md), [quickstart.md](./quickstart.md)

**Tests**: Tests are included because the project constitution requires automated tests for every module's public contract, the spec's Success Criteria (SC-001–SC-007) are fixture-based, and feature 004 suites pin the full-precision display that this feature updates (SC-007). The specification does not mandate TDD; tasks are nevertheless ordered test-first within each phase.

**Organization**: Tasks are grouped by user story. All changes stay inside the existing `src/providers/moonshot/` module (FR-007): one new pure rounding unit shared by the stories lands in Foundational, then each story owns one display projection change in `format.ts` plus its failing tests.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other tasks in the same batch (different files, no dependency on an incomplete task).
- **[Story]**: User story label (`US1`–`US3`); setup, foundational, and polish tasks have no story label.
- Every task names the exact repository path that it creates or changes.

## Path Conventions

Single package at the repository root: production code in `src/`, tests in `tests/`, feature documentation in `specs/005-moonshot-round-hundredths/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish the green baseline and the exact set of pinned full-precision expectations this feature will change (SC-007 evidence).

- [X] T001 Run `bun run verify` on the unmodified workspace and record in this file's Notes section: the passing baseline and every Moonshot display fixture that pins full precision (`tests/unit/providers/moonshot/format.test.ts` `$49.58894` expectations, `tests/contract/moonshot-adapter.test.ts` payload expectations) as the list this feature updates.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The exact-decimal rounding unit every user story consumes.

**Critical**: No user story work starts until this phase completes.

- [X] T002 [P] Add the failing rounding battery in `tests/unit/providers/moonshot/round.test.ts`: table-driven over the full fixture table of `contracts/moonshot-rounding.md` §4 — spec inputs (`2.123456`, `49.58894`, `3.1449`, `2.125`, `2.1350001`, `2.1250001`), binary-artifact halves rounding away from zero on the decimal (`2.675` → `2.68`, `1.005` → `1.01`), negatives (`-2.125` → `-2.13`, `-2.675` → `-2.68`, `-2.5` → `-2.50`), trailing zeros (`2.1` → `2.10`, `3` → `3.00`, `8` → `8.00`), rounded-to-zero (`0.004`, `0`, `-0.001`, `-0.004`, `1.5e-7` → `0.00`, never `-0.00`), carry (`999.995` → `1000.00`), exponent expansion (`1e21` → `1000000000000000000000.00`), and for every row the `data-model.md` §2 `MoonshotRoundedAmount.display` / `MoonshotRoundedAmount.isPositive` invariants (exactly two fractional digits, sign iff negative non-zero, `isPositive` false exactly for `0.00`).
- [X] T003 Implement the pure unit `roundToHundredths(amount: number): MoonshotRoundedAmount` in `src/providers/moonshot/round.ts` per `contracts/moonshot-rounding.md` §2: shortest round-trip decimal via `String(amount)`, exponent expansion into plain digits, magnitude-space rounding by the third fractional digit (`≥ 5` → up, implementing half-away-from-zero), digit-wise carry propagation, exactly-two-decimal output, sign re-attached only for non-zero results; total over every finite number, no `Intl`, no new dependencies, no throw paths. (depends on T002)
- [X] T004 Re-export `roundToHundredths` and the `MoonshotRoundedAmount` type from the module's public entry `src/providers/moonshot/index.ts` per `contracts/moonshot-rounding.md` §1; the module still imports only `src/core` and its own files. (depends on T003)

**Checkpoint**: The rounding unit and its battery are ready and green; display projections can start.

---

## Phase 3: User Story 1 — See the Moonshot pill balance rounded to hundredths (Priority: P1) 🎯 MVP

**Goal**: For sufficient balances, the pill shows the available balance rounded to exactly two decimals per platform symbol (`$2.12`, `¥2.12`, `$49.59`, `$2.10`, `$3.00`) on load and refresh, and a stale pill keeps the rounded snapshot; the insufficiency label behavior is untouched in this phase (US3 owns the verdict change).

**Independent Test**: Feed `formatMoonshotPill`/`formatMoonshotAmount` simulated balances with varying fractional length on both platforms and assert the exact rounded pill text per `contracts/moonshot-rounding.md` §4; run the contract suite for both platform instances and check the pill payload strings.

### Tests for User Story 1

- [X] T005 [P] [US1] Add failing pill tests in `tests/unit/providers/moonshot/format.test.ts` for `formatMoonshotPill`/`formatMoonshotAmount` with sufficient-balance fixtures from `contracts/moonshot-rounding.md` §4 on both platforms: `2.123456` → `$2.12`/`¥2.12`, `49.58894` → `$49.59`, `2.1` → `$2.10`, `3` → `$3.00`, `999.995` → `$1000.00`, `1e21` fixed-decimal without exponent notation; amounts rendered from `data-model.md` §2 `MoonshotRoundedAmount.display` with the symbol prefixed and no grouping/`Intl`; refresh replacement and stale retention render the same rounded text (idempotence). Pill-literal fixtures updated outside the formatter suite (the shared contract suite asserts shape only): `tests/unit/providers/moonshot/adapter.test.ts`, `tests/unit/providers/moonshot/adapter-failures.test.ts`, `tests/unit/providers/production-catalog.test.ts`, `tests/unit/providers/extensibility.test.ts`, `tests/unit/providers/moonshot/status-integration.test.ts` — all `$49.58894`/`¥49.58894` → `$49.59`/`¥49.59`.

### Implementation for User Story 1

- [X] T006 [US1] Implement rounded amount rendering in `src/providers/moonshot/format.ts`: `formatMoonshotAmount` renders `<symbol><data-model.md` §2 `MoonshotRoundedAmount.display>` (minus before the symbol for negatives) and `formatMoonshotPill` renders `<symbol><display>` for the sufficient path per `data-model.md` §3; keep the existing raw `availableBalance <= 0` insufficiency check unchanged in this phase — the verdict switch to the rounded value is User Story 3 (FR-004); keep both functions pure with no `Intl`/grouping. (depends on T002, T003, T004, T005)

**Checkpoint**: User Story 1 is independently functional: sufficient pill amounts are rounded on load, refresh, and stale; insufficient-label behavior unchanged; contract suite green with the new pill payloads.

---

## Phase 4: User Story 2 — See the rounded breakdown in the modal (Priority: P2)

**Goal**: The modal shows the three labelled amounts rounded to two decimals (`$49.59`/`$46.59`/`$3.00`), negative cash as `-$2.13`, unchanged layout, heading, and labels; the modal's available figure matches the pill's exactly. The sufficiency line still uses the existing derivation in this phase (US3 owns the verdict change).

**Independent Test**: Activate the modal via `formatMoonshotDetails` fixtures on both platforms and compare against `contracts/moonshot-rounding.md` §3 layout with §4 rounded amounts; verify pill/modal agreement for the available figure.

### Tests for User Story 2

- [X] T007 [P] [US2] Add failing details tests in `tests/unit/providers/moonshot/format.test.ts` for `formatMoonshotDetails`: exact block per `data-model.md` §3 — `<USD>`/`<CNY>` heading, the three labelled lines rendering `data-model.md` §2 `MoonshotRoundedAmount.display` for available/voucher/cash (`49.58894`→`$49.59`, `46.58893`→`$46.59`, `3.00001`→`$3.00`), negative cash `-2.125` → `-$2.13` and `-2.5` → `-$2.50` (minus before the symbol), integer figures `8` → `$8.00`, one blank line, the final sufficiency line unchanged (still derived from the raw `availableBalance > 0` in this phase), no trailing newline; the modal available figure equals the pill figure for the same snapshot; China never renders the global currency and vice versa. Also update the details expectations in `tests/unit/providers/moonshot/adapter.test.ts` (the end-to-end payload block) from `$46.58893`/`$3.00001` to `$46.59`/`$3.00`.

### Implementation for User Story 2

- [X] T008 [US2] Implement the rounded modal breakdown in `src/providers/moonshot/format.ts` (`formatMoonshotDetails`): render the three labelled lines from `roundToHundredths` of `data-model.md` §3 (available/voucher/cash) with `MoonshotPlatform.currencySymbol`, keeping the heading, labels, separators, blank line, and sufficiency-line placement exactly as in feature 004; leave the sufficiency derivation unchanged until US3; pure formatting only. (depends on T002, T003, T004, T007)

**Checkpoint**: User Stories 1 AND 2 are independently functional: pill and modal amounts are rounded and consistent; layout and the (still raw-based) sufficiency line are unchanged; contract suite green end to end.

---

## Phase 5: User Story 3 — A displayed zero means insufficient balance (Priority: P3)

**Goal**: Switch the verdict to the rounded value (FR-004, clarified): `Insufficient balance` and `Sufficient for API calls: No` whenever the rounded available balance is `0.00` (`0.004`, `0`, `-0.001`), `$0.01`/`Yes` for `0.006`; every other provider's display stays byte-identical.

**Independent Test**: Run the boundary verdict matrix (`data-model.md` §6) through the formatters on both platforms and the production status pipeline; verify non-Moonshot suites pass unchanged.

### Tests for User Story 3

- [X] T009 [P] [US3] Add failing boundary verdict tests in `tests/unit/providers/moonshot/format.test.ts` for the `data-model.md` §6 matrix on both platforms: available `0.004` → pill `Insufficient balance` + modal `Available balance: $0.00` + `Sufficient for API calls: No`; `0` → unchanged `Insufficient balance`/`No`; `-0.001` → `Insufficient balance` with `Available balance: $0.00` and no minus sign (never `-$0.00`); `0.006` → pill `$0.01` + `Sufficient for API calls: Yes`; pill and modal verdicts always agree for the same snapshot (FR-003, FR-004).
- [X] T010 [P] [US3] Add failing end-to-end boundary cases in `tests/unit/providers/moonshot/status-integration.test.ts`: available `0.004` flows through the production catalog/`StatusService` pipeline as a loaded `Insufficient balance` state (not failed, pill openable) with the modal verdict `No`; available `0.006` flows as loaded `$0.01`/`Yes`; non-Moonshot providers (`deepseek`, `zai-coding-plan`, `kimi-code-plan-*`) keep zero Moonshot fetches and unchanged display output.

### Implementation for User Story 3

- [X] T011 [US3] Switch the verdict to the rounded value in `src/providers/moonshot/format.ts`: both `formatMoonshotPill` and the `formatMoonshotDetails` sufficiency line derive from `data-model.md` §2 `MoonshotRoundedAmount.isPositive` of the available balance per `data-model.md` §3/§4 and `contracts/moonshot-rounding.md` §3 (displayed `0.00` → `Insufficient balance`/`No`, positive display → amount/`Yes`), replacing the raw `availableBalance <= 0`/`> 0` checks; remove the transitional raw checks from US1/US2; no other Moonshot behavior changes. (depends on T006, T008, T009, T010)

**Checkpoint**: All user stories are independently functional: rounded amounts everywhere and the verdict always matches the displayed figure; feature 004 suites pass with only the display fixtures updated (SC-007).

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation truth, full validation, optional live check, and constitution/contract review.

- [X] T012 [P] Update documentation per `research.md` R7: `README.md` (Moonshot display claims around the "exactly as reported" and `$49.58894` examples — now rounded to two decimals, e.g. `$49.59`, with the displayed-zero insufficiency rule), `README.ru.md` (mirrored claims), and `src/providers/README.md` (Moonshot module display section: rounding rule, fixed two decimals, verdict from the displayed figure); remove every stale full-precision/no-rounding claim about Moonshot display.
- [X] T013 Run `bun run verify` and `bun run pack:check`; resolve typecheck, Biome, dependency-cruiser, test, and build failures; record the observed results in `specs/005-moonshot-round-hundredths/quickstart.md`. (depends on T011, T012)
- [X] T014 Run the optional live validation in `specs/005-moonshot-round-hundredths/quickstart.md` only if a valid prepaid key for a target platform is already configured; verify rounded pill/modal amounts and the displayed-zero insufficiency rule without copying credentials anywhere; record whether it was performed or skipped in `quickstart.md`. (depends on T013)
- [X] T015 Review the diff against the constitution and `contracts/moonshot-rounding.md`: all production changes confined to `src/providers/moonshot/` (`round.ts` new, `format.ts` modified, `index.ts` exports) with no other module importing the rounding unit (FR-007/SC-006), no `Intl`/new dependencies, TSDoc on the new public API (Constitution IV), and `specs/005-moonshot-round-hundredths/checklists/requirements.md` untouched; fix violations without weakening contracts. (depends on T013)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 runs immediately; its recorded fixture list feeds T005/T007/T013.
- **Foundational (Phase 2)**: T002 → T003 → T004; blocks every user story.
- **User Story 1 (Phase 3)**: Depends on Foundational; T005 → T006.
- **User Story 2 (Phase 4)**: Depends on Foundational; T007 → T008. Independent of US1 (different test cases, same file — serialize edits or land sequentially).
- **User Story 3 (Phase 5)**: Depends on US1+US2 implementations (T006, T008) and its tests (T009, T010); T011 is the single verdict switch.
- **Polish (Phase 6)**: T012 after T011; T013 → T014/T015.

### User Story Dependencies

- **US1 (P1)**: MVP; deliverable after Foundational (sufficient-balance rounding).
- **US2 (P2)**: Deliverable after Foundational; only file-level serialization with US1 in `format.ts`/`format.test.ts` (no logical dependency).
- **US3 (P3)**: Completes the clarified verdict rule; logically depends on US1+US2 projections existing.

### Within Each User Story

- Tests are written and fail before the corresponding implementation.
- `format.ts` tasks serialize: one story edits it at a time (T006 → T008 → T011).
- The story checkpoint runs before moving to the next priority.

### Parallel Opportunities

- Foundational: T002 is standalone; T003 follows it; T004 follows T003.
- US1: T005 (tests) before T006 (implementation); the contract-suite pill expectations ride along in T005.
- US2: T007 before T008; can start in parallel with US1 only if `format.test.ts`/`format.ts` edits are sequenced (recommended: sequential phases for a single-developer flow).
- US3: T009/T010 are parallel test tasks; T011 follows both.
- Polish: T012 parallel with nothing else touching docs; T013–T015 are the final gates.

### Parallel Example: User Story 3

```bash
# Write both failing boundary test groups together:
Task: "Boundary verdict tests in tests/unit/providers/moonshot/format.test.ts"
Task: "End-to-end boundary cases in tests/unit/providers/moonshot/status-integration.test.ts"
```

---

## Data-Model Field Coverage

Every constrained field in `data-model.md` is cited by at least one implementing task.

| Constrained field | Implementing task(s) |
|-------------------|----------------------|
| §2 `MoonshotRoundedAmount.display` | T002, T003, T005, T006, T007, T008 |
| §2 `MoonshotRoundedAmount.isPositive` | T002, T003, T011 |
| §3 pill projection (rounded amount, symbol, verdict) | T005, T006, T011 |
| §3 modal projection (rounded amounts, layout, agreement) | T007, T008, T011 |
| §4 state mapping (insufficient decided by rounded value) | T009, T010, T011 |
| §6 boundary fixture matrix | T009, T010 |

## Implementation Strategy

### MVP First (User Story 1 Only)

1. T001 baseline → T002–T004 rounding unit.
2. T005–T006 rounded pill.
3. **STOP and VALIDATE**: pill shows `$2.12`-style amounts on both platforms; insufficient label unchanged.

### Incremental Delivery

1. Foundational + US1 → rounded pill (MVP).
2. US2 → rounded modal breakdown, pill/modal agreement.
3. US3 → verdict from the displayed figure; boundary matrix green.
4. Polish → docs truthful, `bun run verify`/`pack:check` green, review recorded.

## Notes

- T001 baseline evidence: `bun run verify` green before the change (typecheck, Biome,
  dependency-cruiser, 44 test files / 442 tests, build). Full-precision display fixtures
  that this feature updated: `format.test.ts` (pill + details blocks),
  `adapter.test.ts` (payload pill + details block), `adapter-failures.test.ts` (pill),
  `production-catalog.test.ts` + `extensibility.test.ts` (pill), and
  `status-integration.test.ts` (end-to-end pill literals). The shared contract suite
  (`tests/contract/moonshot-adapter.test.ts`) asserts payload shape only and needed no
  fixture changes; T005/T007 target files were corrected accordingly during execution.
- [P] tasks = different files or no dependency on an incomplete task; `format.ts` and `format.test.ts` are single-file surfaces, so their story tasks stay sequential.
- Every production change stays inside `src/providers/moonshot/`; other providers must keep byte-identical output (SC-006).
- Commit after each task or logical group; stop at any checkpoint to validate the story independently.

---

## Phase 7: Convergence

**Purpose**: Residual work found by `/speckit.converge` on 2026-12-14 after `/speckit.implement`. One LOW documentation-consistency finding; behavior and tests are fully converged (45 test files / 482 tests green at assessment time).

- [X] T016 Align the Phase-1 artifact documentation with the executed implementation per Constitution IV (stale documentation is a defect) and `contracts/moonshot-rounding.md` §6: in `specs/005-moonshot-round-hundredths/contracts/moonshot-rounding.md` §6, correct the test-mapping rows — the exact rounded payload literals live in `tests/unit/providers/moonshot/adapter.test.ts` and `tests/unit/providers/moonshot/status-integration.test.ts` (the shared `tests/contract/moonshot-adapter.test.ts` asserts payload shape only), and the SC-007 fixture updates also touched `tests/unit/providers/moonshot/adapter-failures.test.ts`, `tests/unit/providers/production-catalog.test.ts`, and `tests/unit/providers/extensibility.test.ts`; in `specs/005-moonshot-round-hundredths/research.md` R7, drop the `README.md` ~179 line item (that sentence is DeepSeek's untouched display rule — out of scope per FR-007). Documentation-only; no production or test behavior changes. (contradicts)
