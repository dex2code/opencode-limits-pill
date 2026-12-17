# Tasks: Codebase Review and Hardening

**Input**: Design documents from `/specs/008-codebase-review-hardening/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included — the spec explicitly requests them: FR-004 (regression coverage per fix: fails without, passes with) and FR-008 (gapless failure-matrix coverage).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Single project**: `src/`, `tests/`, `scripts/` at repository root
- Register and measurement log live in `specs/008-codebase-review-hardening/findings.md` (never published — `scripts/check-package.ts` rejects `specs/`)
- Frozen contracts are inventoried in `specs/008-codebase-review-hardening/contracts/frozen-contracts.md` — no task may alter them (spec FR-003, FR-010)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Register skeleton and reviewed-module enumeration

- [X] T001 Create the findings register skeleton at specs/008-codebase-review-hardening/findings.md per research.md R2: three sections — Module Verdicts, Findings, Measurement Log — with columns exactly as defined by data-model.md entities `ModuleVerdict`, `Finding`, and `OptimizationRecord`
- [X] T002 Enumerate the reviewed universe and pre-fill Module Verdicts rows in specs/008-codebase-review-hardening/findings.md: every file under src/core/, src/rpc.ts, src/providers/ (deepseek, moonshot, zai-coding-plan, index.ts), src/server/, src/gui/ (including src/gui/manifest/plugin.toml), scripts/ (build-fixture.ts, build-gui.ts, check-package.ts), tests/helpers/, tests/fixtures/, tests/contract/, tests/unit/ — the coverage invariant of data-model.md `ModuleVerdict.module` requires this list to equal 100% of the enumerated tree

**Checkpoint**: Register exists with every module listed and empty verdicts.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Baseline evidence — must exist before any fix or optimization, or before/after comparisons are impossible

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T003 Capture pre-change baseline into the Measurement Log of specs/008-codebase-review-hardening/findings.md per data-model.md `OptimizationRecord.metric`/`before`: (a) `bun run verify` full output including the exact Biome warning count (expected: 1, `noExplicitAny` in src/gui/contract.d.ts:292); (b) test-phase runtime of `bun run test` (baseline 2026-12-17: 823 ms, 481 checks / 43 files); (c) `npm pack` tarball bytes; (d) per-gate timings for typecheck, lint, depcruise, test, build

**Checkpoint**: Baseline recorded — user story implementation can now begin.

---

## Phase 3: User Story 1 - Full review with a dispositioned findings register (Priority: P1) 🎯 MVP

**Goal**: Every source module reviewed against the research.md R6 checklist and recorded in the register as clean or carrying findings with category, severity, and evidence (spec FR-001, FR-002).

**Independent Test**: Check the register against the module list (quickstart.md §3): 100% verdicts; sample any three findings — each exists, is correctly categorized, and carries evidence.

### Implementation for User Story 1

- [X] T004 [P] [US1] Review src/core/ (errors.ts, provider-adapter.ts, provider-registry.ts, provider-status.ts, settings.ts, subscription-controller.ts, subscription-state.ts) per research.md R6 checklist; record verdicts and findings in specs/008-codebase-review-hardening/findings.md with `Finding.category` and `Finding.severity` per data-model.md (default mapping: defect/reliability → major, debt → minor, context → note)
- [X] T005 [P] [US1] Review src/rpc.ts and src/server/ (credentials.ts, index.ts, plugin.ts, status-service.ts) per research.md R6; record verdicts and findings in specs/008-codebase-review-hardening/findings.md with `Finding.category`/`Finding.severity` per data-model.md; verify credential confinement against frozen-contracts.md §6
- [X] T006 [P] [US1] Review src/providers/ (deepseek/, moonshot/, zai-coding-plan/, index.ts) per research.md R6, including duplication analysis per research.md R5; record verdicts and findings; mark platform-isolated duplication as justified-by-design candidate (frozen-contracts.md §8)
- [X] T007 [P] [US1] Review src/gui/ (contract.d.ts, dialog.ts, i18n/en.ts, ids.ts, init.ts, pill.ts, ports.ts, scheduler.ts, status-client.ts, target.ts, manifest/plugin.toml) per research.md R6; record verdicts and findings; flag the known `any[]` default at src/gui/contract.d.ts:292 as debt finding and the duplicate `createRpcStatusClient(gateway)` at src/gui/init.ts:66/150 as optimization candidate
- [X] T008 [P] [US1] Review scripts/ (build-fixture.ts, build-gui.ts, check-package.ts) per research.md R6; record verdicts and findings in specs/008-codebase-review-hardening/findings.md
- [X] T009 [P] [US1] Review tests/ (helpers/, fixtures/, contract/, unit/) per research.md R6 with emphasis on public-contract coverage of every module; record verdicts and findings in specs/008-codebase-review-hardening/findings.md
- [X] T010 [US1] Verify register completeness in specs/008-codebase-review-hardening/findings.md: every Module Verdicts row has a verdict (coverage invariant of data-model.md `ModuleVerdict.verdict`, SC-001) and every finding row has category, severity, evidence, and a planned disposition path (`Finding.disposition` per data-model.md — fixed in US2/US3/US4, justified, or deferred with `Finding.followUp`); run `bun run verify` to confirm the review itself broke nothing

**Checkpoint**: US1 independently testable — register is complete (SC-001); findings feed US2/US3/US4.

---

## Phase 4: User Story 2 - Reliability hardened without behavior change (Priority: P2)

**Goal**: Adverse conditions and failure conditions verified and, where gaps exist, hardened — with zero change to documented behavior (spec US2, FR-003, FR-008).

**Independent Test**: For each documented failure condition and register adverse condition, automated coverage proves the observable outcome matches frozen-contracts.md §3–§6 exactly; full regression suite stays green.

### Tests for User Story 2

- [X] T011 [P] [US2] Build the adverse-condition matrix from US1 reliability-gap findings in specs/008-codebase-review-hardening/findings.md: in-flight request during target switch, credential rotation between retrievals, provider response violating documented shape in an uncaught way, timer drift around the refresh boundary, dialog open during refresh — for each, record whether automated coverage exists (tests/unit/core/subscription-controller.test.ts, tests/unit/gui/controller-runtime.test.ts, tests/unit/gui/scheduler.test.ts, tests/contract/)
- [X] T012 [P] [US2] Close failure-matrix coverage gaps in tests/contract/ (and tests/unit/ where core logic is involved): for every documented provider failure condition of frozen-contracts.md §3 lacking a test (FR-008), add one asserting the exact documented message and failure code; these lock existing behavior (pass immediately — no behavior change), while any defect fix in T013 must follow FR-004 (test fails without the fix)

### Implementation for User Story 2

- [X] T013 [US2] Fix confirmed reliability defects from the matrix, each with regression coverage that fails without the fix and passes with it (FR-004): likely locations src/core/subscription-controller.ts, src/core/subscription-state.ts, src/gui/target.ts, src/gui/scheduler.ts — apply only behavior-preserving changes (frozen-contracts.md §4–§5); set `Finding.disposition` = fixed with `Finding.dispositionEvidence` = the failing-then-passing test (data-model.md lifecycle)
- [X] T014 [US2] Secret-leak adversarial audit across all hardened paths: verify keys, credential headers, and raw provider bodies never reach pill label, dialog text, RPC output, or logs (frozen-contracts.md §6, spec FR-009) — extend the leak checks in tests/helpers/ and tests/contract/ if any surface lacks an adversarial case; record evidence in specs/008-codebase-review-hardening/findings.md
- [X] T015 [US2] Run the full suite (`bun run verify`) and confirm every previously passing documented expectation is unchanged (SC-006, FR-003); update all US2 finding dispositions in specs/008-codebase-review-hardening/findings.md

**Checkpoint**: US2 independently testable — failure matrix gapless, reliability hardened, behavior identical.

---

## Phase 5: User Story 3 - Tech debt resolved, documentation in sync (Priority: P2)

**Goal**: Debt findings fixed or justified; zero static-analysis warnings with suppressions forbidden; documentation matches code (spec US3, FR-005, FR-006).

**Independent Test**: `bun run lint` reports 0 warnings; pick two debt findings — each fixed (code inspected, FR-004 evidence) or justified (rationale names the upheld contract/principle).

### Implementation for User Story 3

- [X] T016 [P] [US3] Eliminate the single warning in code per research.md R1 (clarification Q1: literal zero, suppressions forbidden): change the generic default at src/gui/contract.d.ts:292 from `any[]` to `[]`, aligning with `Signal`/`ScriptSignal` defaults at lines 202/209; confirm `ctx.CreateSignal()` at src/gui/init.ts:61 and `redrawSignal.Fire()` still typecheck; set the finding's `Finding.dispositionEvidence` = lint output showing 0 warnings
- [X] T017 [P] [US3] Review and remove the unused devDependency per research.md R7: confirm `effect@4.1.0` in package.json has zero imports (grep src/ tests/ scripts/), check bun.lock `@effect/*` entries, remove from devDependencies, run `bun install`; `bun run verify` and `bun run pack:check` must stay green; record justification for every remaining dependency (FR-009) in specs/008-codebase-review-hardening/findings.md
- [X] T018 [P] [US3] Fix remaining minor debt findings (dead code, type looseness at public boundaries) from US1, each with FR-004 evidence; where a fix would change documented behavior, defer instead per FR-010 with `Finding.followUp` (data-model.md)
- [X] T019 [US3] Issue duplication verdicts per research.md R5 for every adapter-duplication finding from T006: dedupe only where semantics are identical for all consumers; record `justified` with rationale for intentional platform isolation (frozen-contracts.md §8) so future reviewers do not re-litigate (US1 acceptance 3)
- [X] T020 [US3] Sync documentation in the same change as code (FR-006): update the module READMEs (src/core/README.md, src/server/README.md, src/gui/README.md, src/providers/README.md) and README.md wherever fixes changed behavior or extension points; verify no module documentation contradicts its code
- [X] T021 [US3] Validate the zero-warning gate: `bun run lint` → 0 warnings, then a single `bun run verify` run fully green (SC-003); update US3 dispositions in specs/008-codebase-review-hardening/findings.md

**Checkpoint**: US3 independently testable — debt dispositioned, gates at literal zero warnings, docs in sync.

---

## Phase 6: User Story 4 - Measured optimizations, no behavior change (Priority: P3)

**Goal**: Every optimization candidate measured; only ≥10% reproducible improvements adopted; rejections recorded (spec US4, FR-007, SC-005 — completeness-based per clarification Q3).

**Independent Test**: The measurement log shows metric/before/after/outcome for 100% of candidates; any adopted measurement reproduces on re-run; regression suite unchanged.

### Implementation for User Story 4

- [X] T022 [US4] Evaluate candidate C1 (test isolation): run `bun run test` with Vitest isolation disabled per research.md R4, confirm all 481+ checks stay green with no cross-file state contamination, measure the test-phase metric against the T003 baseline; record metric/before/after in the Measurement Log per data-model.md `OptimizationRecord` — adopt only if delta ≥10% (`OptimizationRecord.delta`) and reproducible; if adopted, apply the change in vitest.config.ts
- [X] T023 [P] [US4] Evaluate candidate C2 (shipped package size): measure `npm pack` bytes against the T003 baseline, assess removable content without violating scripts/check-package.ts (frozen-contracts.md §1); record the measurement and outcome — adopt only at delta ≥10%, otherwise reject with the recorded reason
- [X] T024 [P] [US4] Evaluate candidate C4 (duplicate client construction): determine whether the second `createRpcStatusClient(gateway)` at src/gui/init.ts:150 is redundant versus the instance wired at line 66; if behavior-neutral removal is proven (tests/unit/gui/controller-runtime.test.ts and tests/unit/gui/status-client.test.ts green, catalog bootstrap unchanged per frozen-contracts.md §4), fix and record before/after in the Measurement Log with FR-004 evidence
- [X] T025 [US4] Evaluate candidate C3 (per-gate verification runtime): compare T003 per-gate timings against post-fix timings; adopt only a strictness-preserving change with delta ≥10% on its measured metric; record outcome in the Measurement Log
- [X] T026 [US4] Close the Measurement Log in specs/008-codebase-review-hardening/findings.md: 100% of candidates identified by the review evaluated (SC-005, completeness-based), every `OptimizationRecord.outcome` = adopted (delta ≥10% reproduced) or rejected (reason recorded); confirm observable behavior unchanged via `bun run verify`

**Checkpoint**: US4 independently testable — measurement log complete, adopted changes reproduce, behavior identical.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Final validation and documentation of the whole feature

- [X] T027 [P] Update the "Verification state" section in README.md with the 008 outcome (gates green, warning count 0, register location) following the existing per-feature format
- [X] T028 Run the full quickstart.md validation (§1–§7) end-to-end and record results in specs/008-codebase-review-hardening/findings.md
- [X] T029 Final acceptance sweep: SC-001–SC-006 all verifiable from the register + gates (`bun run verify`, `bun run pack:check`, `bun run fixtures:build`); fix any gap found and re-run; every finding in the register carries exactly one disposition (SC-002)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — T001 → T002 sequentially (T002 fills the file T001 creates)
- **Foundational (Phase 2)**: depends on Setup — T003 baseline MUST precede any fix or measurement (US2–US4)
- **US1 (Phase 3)**: depends on Phase 2; review tasks T004–T009 are parallel; T010 closes the phase
- **US2 (Phase 4)**: depends on US1 findings (T010); T011/T012 parallel, then T013 → T014 → T015
- **US3 (Phase 5)**: depends on US1 debt findings; T016/T017/T018 parallel, then T019 → T020 → T021
- **US4 (Phase 6)**: depends on US1 candidates + T003 baseline; T023/T024 parallel; T022/T025 sequential within the phase; T026 closes
- **Polish (Phase 7)**: depends on all user stories complete — T027 → T028 → T029

### User Story Dependencies

- **US1 (P1)**: foundation for everything — no dependencies beyond Phase 2
- **US2 (P2)**: consumes US1 reliability-gap findings; independent of US3/US4
- **US3 (P2)**: consumes US1 debt findings; independent of US2/US4 (T021's zero-warning gate assumes T016)
- **US4 (P3)**: consumes US1 optimization candidates + baseline; independent of US2/US3

### Within Each User Story

- Matrix/verdict tasks before fix tasks
- Fixes with FR-004 evidence before disposition updates
- Register updated after every code change (append-only per data-model.md lifecycle)

### Parallel Opportunities

- T004–T009 (US1): six independent module-group reviews
- T011+T012 (US2), T016+T017+T018 (US3), T023+T024 (US4): different files, no shared state
- Stories themselves: after US1, US2/US3/US4 can proceed in parallel (single maintainer: execute in priority order P1 → P2 → P2 → P3)

---

## Parallel Example: User Story 1

```bash
# Launch all module-group reviews together:
Task: "Review src/core/ per research.md R6 (T004)"
Task: "Review src/rpc.ts + src/server/ (T005)"
Task: "Review src/providers/ incl. duplication analysis (T006)"
Task: "Review src/gui/ (T007)"
Task: "Review scripts/ (T008)"
Task: "Review tests/ (T009)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001–T002)
2. Complete Phase 2: Foundational baseline (T003) — CRITICAL: fixes without baselines cannot prove ≥10% or behavior preservation
3. Complete Phase 3: US1 full review (T004–T010)
4. **STOP and VALIDATE**: register covers 100% of modules with dispositioned findings (SC-001; dispositions assigned across later stories)

### Incremental Delivery

1. Setup + Foundational → baseline recorded
2. US1 → review complete, findings feed everything (MVP)
3. US2 → reliability hardened, failure matrix gapless
4. US3 → zero warnings, docs in sync
5. US4 → measured optimizations with complete log
6. Polish → quickstart validated, acceptance sweep green

### Notes

- Frozen contracts (contracts/frozen-contracts.md) are read-only for this feature: discrepancies resolve code → docs, never docs → code (spec Edge Cases)
- Every fix task ends with: `bun run verify` green + register row updated
- No OpenCode Desktop manual session required (behavior-preserving; deterministic doubles per spec Assumptions)
- Commit after each task or logical group

---

## Phase 8: Convergence

**Purpose**: Remaining work found by /speckit.converge (2026-12-17) — assesses the present code state against spec/plan/tasks.

- [X] T030 Update the "Production entry (index.ts)" section in src/server/README.md to match the code per FR-006 (partial): the adapters factory passes four bundles (`deepseek`, `zaiCodingPlan`, `moonshotAi`, `moonshotAiCn` — see src/server/index.ts and src/providers/index.ts), and the production catalog contains four providers, so `listProviders` returns `{ providerIDs: ["deepseek", "zai-coding-plan", "moonshotai", "moonshotai-cn"] }`; also record the correction as evidence on the register's T020 docs-sync outcome in specs/008-codebase-review-hardening/findings.md; validate with `bun run verify` (zero warnings)
