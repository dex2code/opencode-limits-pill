---
description: "Tasks for splitting provider failure reasons into distinct safe kinds"
---

# Tasks: Provider Failure Reasons

**Input**: Design documents from `/specs/010-provider-failure-reasons/`

**Prerequisites**: [plan.md](./plan.md) · [spec.md](./spec.md) · [research.md](./research.md) · [data-model.md](./data-model.md) · [contracts/failure-reasons.md](./contracts/failure-reasons.md) · [quickstart.md](./quickstart.md)

**Tests**: Required by the spec — FR-014/SC-007 demand automated coverage asserting the exact message and code for every documented reason per provider, and FR-015/SC-004 require frozen texts byte-identical. Each user story therefore carries unit-test tasks (bundled into per-provider vertical slices) plus contract-suite tasks, mirroring `tests/contract/` + `tests/unit/providers/*`.

**Organization**: Tasks are grouped by user story — US1 envelope code (P1, Z.AI + Moonshot) → US2 non-JSON body (P2, all providers) → US3 unexpected HTTP status (P3, all providers) — matching the spec's priority order and the rollout order from plan.md (Z.AI reference → Moonshot → DeepSeek). The stories touch overlapping provider files, so execute the phases **sequentially**; `[P]` marks parallelism *within* a phase (different provider trees or independent files). Partial adoption is user-visible-consistent (spec Assumptions), so each story is a valid stopping point.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Exact file paths in descriptions; constraints cited as `data-model.md` → `Entity.field`

## Path Conventions

Single project at repository root: `src/`, `tests/`, `README.md`, `README.ru.md`, `package.json`.

---

## Phase 1: Setup

**Purpose**: Prove the baseline is green before any vocabulary changes.

- [X] T001 Run `bun run verify` (dual `tsc --noEmit`, Biome, dependency-cruiser, Vitest, GUI emit) on the untouched tree — expected: all green, zero warnings, zero skipped checks. Record the passing test count as the regression baseline for the story checkpoints (frozen texts FR-009, pill behavior FR-012, existing failure kinds FR-013).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared prerequisites for all user stories.

None — the existing `ProviderAdapterError`/`ErrorDetail` (`{message, code}`) contract already carries arbitrary safe reasons, so no shared infrastructure must change before the stories (plan.md Constitution Check #1). Each story brings its own core guard and vocabulary entries; the contract-harness mechanism is introduced by its first consumer in Phase 3 (T012) and reused afterwards.

---

## Phase 3: User Story 1 — See the error code the provider reported (Priority: P1) 🎯 MVP

**Goal**: A validated numeric envelope error code inside HTTP 200 surfaces as
`Z.AI reported error code N for the usage request.` / `<displayName> reported error code N
for the balance request.` (codes `*.provider_error_code`) for Z.AI and both Moonshot
platforms; every invalid code falls back to the frozen structural text.

**Independent Test**: [quickstart.md](./quickstart.md) §"Automated gates" + §"Fallback rules spot-check" — `bunx vitest run tests/unit/providers tests/contract` with only this story implemented: envelope fixtures show the exact code-bearing message; string/fractional/negative/oversized/missing codes and success codes (`200`/`0`) show the frozen text; pill tests unchanged.

### Implementation for User Story 1

- [X] T002 [US1] Add the envelope-code guard to `src/core/errors.ts`: export `isValidEnvelopeCode` plus `ENVELOPE_CODE_MIN`/`ENVELOPE_CODE_MAX` constants (integer 0–999999 inclusive, `Number.isInteger`), each with its contract doc comment; add all three to the `./errors` export block in `src/core/index.ts`. Canonical rule: data-model.md → `Validated Numeric Parameter` (envelope-code row; fallback: frozen structural reason, never interpolate).
- [X] T003 [US1] Add the `providerErrorCode` vocabulary entry to `src/providers/zai-coding-plan/constants.ts`: message template `` (n) => `Z.AI reported error code ${n} for the usage request.` `` in `ZAI_FAILURE_MESSAGES` and code `zai-coding-plan.provider_error_code` in `ZAI_FAILURE_CODES`. Canonical row: data-model.md → `Failure Reason` (zai-coding-plan / `provider_error_code`).
- [X] T004 [US1] Parameterize `createZaiCodingPlanFailure(kind, code?)` in `src/providers/zai-coding-plan/errors.ts`: `providerErrorCode` interpolates only when `isValidEnvelopeCode(code)` passes; otherwise construct the frozen `unexpectedResponse` kind instead (data-model.md → `Failure construction` fallback rule). Existing kinds keep signatures and messages.
- [X] T005 [US1] Extend `decodeZaiCodingPlanUsage` in `src/providers/zai-coding-plan/usage.ts`: failure variant gains optional validated `code`; implement the classification order of data-model.md → `Z.AI decode result` (plain-record → structural; `1000` → `credentialRejected`; `1113` → `noPlan`; validated code ≠ success `200` → `providerErrorCode` carrying N; success code `200` in a failed envelope, missing/non-numeric/out-of-range code, and all shape violations → structural).
- [X] T006 [US1] Thread the code through `decodeOrThrow` in `src/providers/zai-coding-plan/client.ts` so the decode failure's `code` reaches `createZaiCodingPlanFailure` unchanged.
- [X] T007 [US1] Update Z.AI unit tests — `tests/unit/providers/zai-coding-plan/usage.test.ts`, `client.test.ts`, `adapter-failures.test.ts`: code `1234` → exact `Z.AI reported error code 1234 for the usage request.` + `zai-coding-plan.provider_error_code`; `1000`/`1113` keep their existing messages (SC-004); `"1234"`, `1.5`, `-3`, `1000000`, missing → frozen text + `zai-coding-plan.unexpected_response`; success `200` with failed envelope → frozen text (SC-001, SC-005).
- [X] T008 [P] [US1] Moonshot vocabulary + ctor: add `providerErrorCode` displayName templates (`Moonshot AI reported error code ${n} for the balance request.` / `Moonshot AI (China) reported error code ${n} for the balance request.`) to `MOONSHOT_FAILURE_MESSAGES` and suffix `provider_error_code` to `MOONSHOT_FAILURE_CODE_SUFFIXES` in `src/providers/moonshot/constants.ts`; parameterize `createMoonshotFailure(platform, kind, code?)` in `src/providers/moonshot/errors.ts` with the same `isValidEnvelopeCode` guard + frozen fallback (data-model.md → `Failure Reason` moonshotai/moonshotai-cn rows, `Failure construction`).
- [X] T009 [US1] Change `decodeMoonshotBalance` in `src/providers/moonshot/balance.ts` to the discriminated result of data-model.md → `Moonshot decode result` (`balance` / `providerError{code}` for validated `code ≠ 0` / `malformed`) with its classification order (non-object or missing/non-numeric/out-of-range code → `malformed`; `code = 0` with unusable figures → `malformed`).
- [X] T010 [US1] Map the result variants in `src/providers/moonshot/client.ts`: `providerError` → platform's code-bearing failure, `malformed` → frozen structural failure, `balance` → success (unchanged).
- [X] T011 [US1] Update Moonshot unit tests — `tests/unit/providers/moonshot/balance.test.ts`, `client.test.ts`, `adapter-failures.test.ts`: code `7` on both platforms → exact platform messages + `moonshotai.provider_error_code` / `moonshotai-cn.provider_error_code`; code `"2"` → frozen; code `0` with unusable figures → frozen; non-object payload → frozen (SC-001, SC-005).
- [X] T012 [US1] Extend the generic contract suite per research §R7: add the documented-reason pairs field to `AdapterContractHarness` in `tests/contract/adapter-suite.ts` and assert for every pair the exact message, the exact stable code, and that `harness.secret` never appears (FR-011, FR-014).
- [X] T013 [P] [US1] Supply the Z.AI pairs in `tests/contract/zai-coding-plan-adapter.test.ts`: the `provider_error_code` reason (envelope fixture with code) and the frozen structural reason (shape-violation fixture) with exact message + code from contracts/failure-reasons.md §2.
- [X] T014 [P] [US1] Supply the Moonshot pairs in `tests/contract/moonshot-adapter.test.ts` for both platforms: `provider_error_code` + frozen structural (contracts/failure-reasons.md §2).
- [X] T015 [US1] Story checkpoint: `bunx vitest run tests/unit/providers tests/contract` green, then full `bun run verify` green — pill/state tests pass unchanged (FR-012, SC-006) and all structural-anomaly tests still pass byte-identically (FR-009, SC-004).

**Checkpoint**: Envelope-code diagnosis works end to end for Z.AI + both Moonshot platforms; every invalid code falls back to the frozen text — a shippable MVP increment.

---

## Phase 4: User Story 2 — Distinguish responses that were not JSON (Priority: P2)

**Goal**: A body that fails JSON parsing on the success status produces `… returned a
response that was not valid JSON.` (codes `*.invalid_json`) for all four adapters.

**Independent Test**: [quickstart.md](./quickstart.md) §"Automated gates" — empty/whitespace/HTML/plain-text body fixtures per provider yield the exact provider non-JSON message and `*.invalid_json` code; no body fragment appears anywhere (SC-002, SC-005).

### Implementation for User Story 2

- [X] T016 [P] [US2] Z.AI slice: add the `invalidJson` entry (message `Z.AI returned a response that was not valid JSON.`, code `zai-coding-plan.invalid_json`) to `src/providers/zai-coding-plan/constants.ts` and map the `response.json()` catch to it in `src/providers/zai-coding-plan/client.ts`; update `tests/unit/providers/zai-coding-plan/client.test.ts` + `adapter-failures.test.ts` (empty body, HTML document → exact message + code). Canonical row: data-model.md → `Failure Reason` (zai-coding-plan / `invalid_json`).
- [X] T017 [P] [US2] Moonshot slice: add both `invalidJson` displayName entries + suffixes to `src/providers/moonshot/constants.ts` and map the JSON catch in `src/providers/moonshot/client.ts`; update `tests/unit/providers/moonshot/client.test.ts` + `adapter-failures.test.ts` for both platforms. Canonical rows: data-model.md → `Failure Reason` (moonshotai, moonshotai-cn / `invalid_json`).
- [X] T018 [P] [US2] DeepSeek slice: add the `invalidJson` entry (message `DeepSeek returned a response that was not valid JSON.`, code `deepseek.invalid_json`) to `src/providers/deepseek/constants.ts`, map the JSON catch in `src/providers/deepseek/client.ts`, and remap its existing "maps invalid JSON on HTTP 200" test in `tests/unit/providers/deepseek/client.test.ts` to the new message + code. Do not read a body `code` field — data-model.md → `DeepSeek decode path` (unchanged; no envelope code exists).
- [X] T019 [US2] Contract pairs: add the non-JSON reason to the harness pairs in `tests/contract/zai-coding-plan-adapter.test.ts`, `moonshot-adapter.test.ts` (both platforms), and `deepseek-adapter.test.ts` (contracts/failure-reasons.md §2), so the generic suite asserts exact message + code + secret absence (FR-014).
- [X] T020 [US2] Story checkpoint: `bunx vitest run tests/unit/providers tests/contract` green, then `bun run verify` green — DeepSeek's malformed-data case still expects the frozen text (SC-004).

**Checkpoint**: All four adapters distinguish non-JSON bodies with exact per-provider texts.

---

## Phase 5: User Story 3 — See the unexpected HTTP status (Priority: P3)

**Goal**: A status outside the recognized set but within 100–599 produces `… returned
unexpected HTTP status N.` (codes `*.unexpected_status`) for all providers; statuses
outside 100–599 fall back to the frozen structural text.

**Independent Test**: [quickstart.md](./quickstart.md) §"Fallback rules spot-check" — `302`/`418`/`404` fixtures yield the exact status message with the number; `999`/`600`/`99` yield the frozen text; recognized statuses (401/402/403/429/5xx) keep their dedicated messages (SC-003, SC-004).

### Implementation for User Story 3

- [X] T021 [US3] Add the HTTP-status guard to `src/core/errors.ts`: export `isValidHttpStatus` plus `HTTP_STATUS_MIN`/`HTTP_STATUS_MAX` constants (integer 100–599 inclusive, `Number.isInteger`) with contract docs; add to the `./errors` export block in `src/core/index.ts`. Canonical rule: data-model.md → `Validated Numeric Parameter` (HTTP-status row; RFC 9110 §15; fallback: frozen structural reason).
- [X] T022 [P] [US3] Z.AI slice: add the `unexpectedStatus` template (`Z.AI returned unexpected HTTP status ${n}.`, code `zai-coding-plan.unexpected_status`) to `src/providers/zai-coding-plan/constants.ts`; in `src/providers/zai-coding-plan/client.ts` `mapFailureStatus` fall-through, throw `unexpectedStatus` with the status when `isValidHttpStatus` passes, else the frozen structural kind; update `tests/unit/providers/zai-coding-plan/client.test.ts` + `adapter-failures.test.ts` (existing catch-all status rows remap; add `302`/`418` and `999`/`600` cases). Canonical row: data-model.md → `Failure Reason` (zai-coding-plan / `unexpected_status`); ctor fallback per `Failure construction`.
- [X] T023 [P] [US3] Moonshot slice: both `unexpectedStatus` displayName entries + suffixes in `src/providers/moonshot/constants.ts`; same fall-through change in `src/providers/moonshot/client.ts`; update `tests/unit/providers/moonshot/client.test.ts` + `adapter-failures.test.ts` for both platforms. Canonical rows: data-model.md → `Failure Reason` (moonshotai, moonshotai-cn / `unexpected_status`).
- [X] T024 [P] [US3] DeepSeek slice: add the `unexpectedStatus` entry (`DeepSeek returned unexpected HTTP status ${n}.`, code `deepseek.unexpected_status`) to `src/providers/deepseek/constants.ts`; extend `createDeepSeekFailure` with the optional validated parameter + frozen fallback in `src/providers/deepseek/errors.ts` (data-model.md → `Failure construction`); change the `mapFailureStatus` fall-through in `src/providers/deepseek/client.ts` (402 stays `insufficientBalance`, FR-013); update `tests/unit/providers/deepseek/client.test.ts` status table (rows `400`/`404`/`408`/`201` remap to the new message + code; add `999` → frozen) + `adapter-failures.test.ts`.
- [X] T025 [US3] Contract pairs: add the unexpected-status reason (with-number fixture) and the out-of-range-status fallback pair to `tests/contract/zai-coding-plan-adapter.test.ts`, `moonshot-adapter.test.ts`, `deepseek-adapter.test.ts` (contracts/failure-reasons.md §2–§3).
- [X] T026 [US3] Story checkpoint: `bunx vitest run tests/unit/providers tests/contract` green, then `bun run verify` green — recognized-status cases (401/402/403/429/5xx) still pass byte-identically (FR-013, SC-004).

**Checkpoint**: All three causes are distinct, safe, and code-stable across every adapter; the catch-all remains only for structural anomalies.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, release metadata, and the final end-to-end validation (FR-015 — same change as the behavior).

- [X] T027 [P] Bump the release: `package.json` `version` `0.7.0` → `0.8.0` and `src/gui/manifest/plugin.toml` version to match (`pack:check` invariant); add the `010` entry to the README.md "Verification state" section summarizing the split + gates (research §R9; entry pattern: the 009 entry).
- [X] T028 [P] Update the README.md per-provider failure tables (DeepSeek ≈ line 90, Z.AI ≈ 163, Moonshot ≈ 221): shrink the catch-all row to structural anomalies, add rows for the new reasons with exact messages + codes per contracts/failure-reasons.md §2.
- [X] T029 [P] Update README.ru.md the same way (tables ≈ lines 93/169/227 + the mirrored verification-state section), keeping the Russian prose around the canonical English messages/codes.
- [X] T030 [P] Amend the specs per FR-015 / research §R8: `specs/003-zai-coding-plan-adapter/spec.md` (FR-019 + the unrecognized-failure-code edge case), `specs/004-moonshot-balance-adapters/spec.md` (FR-008/FR-015 catch-all wording), `specs/002-deepseek-balance-adapter/spec.md` (FR-015 + failure rows) — supersede only for the three new causes; frozen structural texts stay authoritative.
- [X] T031 [P] Extend `specs/008-codebase-review-hardening/contracts/frozen-contracts.md` §3: add `provider_error_code` (Z.AI, Moonshot both), `invalid_json`, `unexpected_status` to the per-provider kind lists; keep the section's "fixed safe English" and secret rules wording.
- [X] T032 Final validation per [quickstart.md](./quickstart.md): `bun run verify`, `bun run pack:check`, both documentation `grep` checks pass, and the adversarial fallback cases from §"Fallback rules spot-check" are present in the suites (SC-001…SC-007; coverage gaps stay zero, extending spec 008 FR-008).

---

## Phase 7: Convergence

**Purpose**: Residual items found by `/speckit.converge` (2026-12-18) after the implementation pass. All FR/SC/edge-case/plan-decision obligations verified satisfied; one unrequested change surfaced for review.

- [X] T033 Review and resolve the `bun.lock` metadata drift found in the change surface: `bun` tooling regenerated it to match the pre-existing uncommitted `@opencode/plugin` pin bump 2.6.3 → 2.6.4 in `package.json`, while this feature's plan (research §R9) keeps the host target unchanged and the README supported-platform statement still names 2.6.3 — decide either to keep pin+lock at 2.6.4 and update the supported-platform statement in the dedicated host-update feature (Constitution IV: docs in the same change), or revert the pin and `bun.lock` to 2.6.3 so this feature commits without unrelated metadata drift per plan §R9 / spec Out of Scope (unrequested) → RESOLVED 2026-12-18: the user chose to **keep the pin and `bun.lock` at 2.6.4** (deliberate pre-existing bump; feature 010's diff stays as is); the supported-platform statement (README "Desktop 2.6.3 via @opencode/plugin@2.6.3") is to be updated in the dedicated host-update feature, 009-pattern, once Desktop 2.6.4 is verified. No files changed by this task.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 first — the baseline proves later diffs are attributable.
- **Foundational (Phase 2)**: none.
- **User Stories (Phases 3–5)**: execute **sequentially** US1 → US2 → US3. Functionally independent (each is testable alone; partial adoption is consistent — spec Assumptions), but they edit the same provider files (`constants.ts`, `client.ts`, tests), so sequential order avoids conflicts and matches the rollout order (Z.AI reference → Moonshot → DeepSeek).
- **Polish (Phase 6)**: after all stories; T029 last.

### Within Each Story

- Vocabulary (`constants.ts`) → failure constructor (`errors.ts`) → decoder/classification (`usage.ts`/`balance.ts`) → client mapping (`client.ts`) → unit tests → contract pairs → story checkpoint.
- The two provider chains inside US1 (T003–T007 and T008–T011) are independent of each other and may interleave; each chain is internally ordered.
- The core guards (T002, T021) precede their first consumer within the same story.

### Parallel Opportunities

- **US1**: T008 (Moonshot chain) can start alongside T003 (Z.AI chain) once T002 lands; T013/T014 contract pairs run in parallel after T012.
- **US2**: T016/T017/T018 are three disjoint provider trees — fully parallel; T019 afterwards.
- **US3**: T022/T023/T024 disjoint provider trees after T021; T025 afterwards.
- **Polish**: T027–T031 are disjoint files — fully parallel before T032.

---

## Parallel Example: User Story 2

```bash
# After US1's checkpoint, launch the three provider slices together:
Task: "Z.AI slice (constants + client catch + unit tests)"
Task: "Moonshot slice (constants + client catch + unit tests)"
Task: "DeepSeek slice (constants + client catch + unit tests)"
# Then the contract pairs task, then the story checkpoint.
```

## Parallel Example: User Story 1 (provider chains)

```bash
# After T002 (core guard):
Chain A: T003 → T004 → T005 → T006 → T007 (Z.AI)
Chain B (parallel): T008 → T009 → T010 → T011 (Moonshot)
# Then: T012 (harness) → T013 ∥ T014 → T015 (checkpoint)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. T001 baseline green.
2. Phase 3 complete → **the highest-value diagnosis ships**: provider-reported envelope codes (currently lost entirely) become visible for Z.AI + Moonshot, with safe fallbacks.
3. Stop and validate via T015 + quickstart — a consistent, releasable state.

### Incremental Delivery

1. US1 (MVP) → US2 adds non-JSON distinction across all adapters → US3 adds status numbers → Polish makes docs/contract/release metadata match (FR-015).
2. Each checkpoint (`bun run verify` + targeted suites) is a commit point; frozen-text byte-identity is re-proven at every checkpoint.

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks (within the current phase).
- Safety is non-negotiable at every task: only validated integers interpolated; no credentials, headers, bodies, or provider `msg` anywhere (FR-011).
- No new runtime dependencies; no changes to `src/server/`, `src/gui/`, `src/rpc.ts`, retry/timeout, or logging (spec Out of Scope).
