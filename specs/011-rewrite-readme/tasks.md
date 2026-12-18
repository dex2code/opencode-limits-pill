---
description: "Tasks for fixing the supported-platform statement and rewriting both READMEs for the ordinary user"
---

# Tasks: Rewrite README for Users

**Input**: Design documents from `/specs/011-rewrite-readme/`

**Prerequisites**: [plan.md](./plan.md) · [spec.md](./spec.md) · [research.md](./research.md) · [data-model.md](./data-model.md) · [contracts/readme-structure.md](./contracts/readme-structure.md) · [quickstart.md](./quickstart.md)

**Tests**: None requested — documentation-only change with no automated suites. Validation is the shell-check + read-through guide in [quickstart.md](./quickstart.md); each story carries a checkpoint task that runs its slice of that guide.

**Organization**: Tasks are grouped by user story — US1 statement fix (P1, surgical patch of both files' install sections, the shippable misinstall fix) → US2 README.md rewrite (P2, full plain-language user guide) → US3 README.ru.md mirror (P3). The stories touch the same files in sequence, so execute the phases **sequentially**; `[P]` marks parallelism *within* a phase (different files). US1's corrected statement carries over into US2's rewrite verbatim (research §R4); US3 mirrors US2's result (research §R6). Each story is a valid stopping point.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Exact file paths in descriptions; constraints cited as `data-model.md` → `Entity.field` or `contracts/readme-structure.md` → section

## Path Conventions

Single project at repository root: `README.md`, `README.ru.md`, `src/gui/README.md`, `specs/`. No runtime code, no tests, no package manifest changes (spec FR-011).

---

## Phase 1: Setup

**Purpose**: Record the before-state that the acceptance metrics are measured against.

- [X] T001 Capture the baseline on the untouched tree: `npm view opencode-limits-pill version dependencies` and `npm view opencode-limits-pill@0.7.0 dependencies` and `npm view opencode-limits-pill@0.6.0 dependencies` (must reproduce research.md §R1), `wc -l README.md README.ru.md` (expected 505 / 461), `grep -n "2\.6\.3" README.md README.ru.md src/gui/README.md` (expected: README.md lines 323, 411, 446, 461–470; README.ru.md lines 325, 413; src/gui/README.md line 3). Record outputs in the feature notes for the checkpoints.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Guards that must hold before any user story work.

- [X] T002 Registry drift guard (009 T001 pattern): run `npm view opencode-limits-pill version dependencies dist-tags` — if `latest` is no longer `0.8.0` or `@opencode/plugin` is no longer `2.6.4`, **STOP** and re-run research.md §R1 before any edit. Drift of `@opencode/plugin`'s own `latest` tag alone does NOT invalidate this feature (the statement describes the published 0.8.0 pin, research §R1) — record it, continue.

**Checkpoint**: Fact base confirmed live; edits may begin.

---

## Phase 3: User Story 1 — Supported-platform statement matches the published release (Priority: P1) 🎯 MVP

**Goal**: Both READMEs' install sections name OpenCode Desktop 2.6.4 via `@opencode/plugin@2.6.4` as the only current host release and give every older host release a pinned line with a ready-to-run command — as a surgical patch of the current files, without waiting for the rewrite.

**Independent Test**: [quickstart.md](./quickstart.md) §2 (registry cross-check + greps) with only this story applied: statement names 2.6.4, three command lines present per file, no 2.6.3-as-current claim remains.

### Implementation for User Story 1

- [X] T003 [US1] Replace the stale statement paragraph in the "Install, update, remove" section of `README.md` (currently "Supported platform: **OpenCode Desktop 2.6.3** (Psychoscript GUI contract 1.21 via `@opencode/plugin@2.6.3`) …"): land the frozen English wording of contracts/readme-structure.md → §2 verbatim — Desktop 2.6.4 via `@opencode/plugin@2.6.4`, mapping with commands Desktop 2.6.3 → 0.7.0, Desktop 2.6.0–2.6.2 → 0.6.0, Desktop 2.5.1 → 0.5.0. Canonical fields: data-model.md → `PlatformStatement` (named host release, all three mapping entries). Do not touch any other section.
- [X] T004 [P] [US1] Same replacement in `README.ru.md` (install section, currently naming Desktop 2.6.3): land the frozen Russian wording of contracts/readme-structure.md → §2; same data-model.md → `PlatformStatement` fields.
- [X] T005 [US1] Story checkpoint: run quickstart.md §2 checks — `grep -n "opencode2 plugin add opencode-limits-pill@" README.md README.ru.md` shows three command lines per file; no line in either file presents 2.6.3 as the current platform; `git status --porcelain` shows only the two READMEs changed (plus `specs/011-rewrite-readme/`). SC-001 holds at this point.

**Checkpoint**: The misinstall risk is fixed in the published-perspective docs — a shippable MVP increment even before the rewrite.

---

## Phase 4: User Story 2 — The README speaks to the ordinary user (Priority: P2)

**Goal**: README.md becomes a plain-language user guide implementing the section contract: user-relevant content only, maintainer content gone, binding volume metric met.

**Independent Test**: [quickstart.md](./quickstart.md) §3 (volume), §4 (forbidden content), §5 (preservation), §6 (outline parity against the contract), and the manual read-through items 2–4 — all passing on README.md alone.

### Implementation for User Story 2

- [X] T006 [US2] Rewrite `README.md` sections 1–3 per contracts/readme-structure.md → §1: H1 + language switcher; "What it is" in 2–3 plain sentences (no architecture or fixture-adapter claims — research §R2); "Supported providers" as four short blocks per contracts/readme-structure.md → §3 (one concrete pill-text example each, 1–2 sentences on the dialog, no provider IDs, no render blocks) plus the "any other provider stays hidden with zero requests" line. Canonical block rules: data-model.md → `ProviderBlock` (pill example, dialog summary, forbidden rendered examples).
- [X] T007 [US2] Rewrite `README.md` sections 4–5: "Install, update, remove" carrying the US1-corrected statement (T003) verbatim into the new structure plus the three `opencode2` commands and the npm package link; "Configure the refresh interval" with option `refreshIntervalSeconds`, default 180 s, accepted range 30–3600 whole seconds, a jsonc example, the silent-normalize-to-180 rule, and "applies from the next app start" — drop the 0.5.x host-store migration note (research §R2). Canonical fields: data-model.md → `PlatformStatement`.
- [X] T008 [US2] Rewrite `README.md` sections 6–9: "What the pill shows" — the five states in user language per data-model.md → `PillStatesList` (hidden/retrieving/loaded/failed/stale, short visual hints, click behavior); "If something fails" — failed pill `Failed to get data!`, dialog shows a short safe message (one example), stale keeps last values + reason + last successful update, never contains keys or response data; "Development" — pointer links only (src/core/README.md, src/server/README.md, src/gui/README.md, src/providers/README.md, AGENTS.md, specs/); "License" — MIT one-liner. Preserve the language switcher and MIT lines (data-model.md → `Document` preserved elements; FR-010).
- [X] T009 [US2] Story checkpoint on `README.md`: `wc -l README.md` ≤ 202 with target ≤ 200 (data-model.md → `Document` line metric; clarification Q2); quickstart.md §4 greps return no matches; heading list matches contracts/readme-structure.md → §1 in order and count (§6-style check against the contract); `git status --porcelain` unchanged in scope.

**Checkpoint**: README.md is the plain-language user guide — independently shippable.

---

## Phase 5: User Story 3 — The Russian mirror stays a mirror (Priority: P3)

**Goal**: README.ru.md implements the same section contract as README.md: identical structure, identical facts, plain Russian, product strings verbatim.

**Independent Test**: [quickstart.md](./quickstart.md) §2/§3/§4/§5 on README.ru.md plus §6 mirror-parity check against README.md; manual read-through item 1 on the Russian install section.

### Implementation for User Story 3

- [X] T010 [US3] Rewrite `README.ru.md` sections 1–3 mirroring `README.md` (T006 result): Russian titles from contracts/readme-structure.md → §1, same facts; the four provider blocks restated per contracts/readme-structure.md → §3; pill text examples (`5h usage: 4%`, `Insufficient balance`, …) stay verbatim English (research §R6). Canonical block rules: data-model.md → `ProviderBlock`.
- [X] T011 [US3] Rewrite `README.ru.md` sections 4–9 mirroring `README.md` (T007/T008 result): install section with the Russian statement from contracts/readme-structure.md → §2 (data-model.md → `PlatformStatement` fields), configuration section, states list, failure section, development pointers, MIT license (data-model.md → `Document` preserved elements).
- [X] T012 [US3] Story checkpoint on `README.ru.md`: `wc -l README.ru.md` ≤ 202, target ≤ 200 (data-model.md → `Document` line metric); quickstart.md §4 greps return no matches; §6 parity check passes — identical heading count to README.md, 9 rows, same nesting levels and order; §5 switcher + MIT present; quickstart.md §2 statement checks pass on the Russian file (spec US3 acceptance scenario 2).

**Checkpoint**: Both files implement the contract; no stale platform statement survives in either language.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Cross-file consistency and the end-to-end validation record.

- [X] T013 [P] Apply the one-line accuracy fix in `src/gui/README.md`: line 3 "The desktop interface half for OpenCode Desktop 2.6.3" → "…for OpenCode Desktop 2.6.4" (spec FR-006, research §R8). No other edit to that file; `git diff --stat src/gui/README.md` must show exactly 1 insertion(+), 1 deletion(-).
- [X] T014 Run the full [quickstart.md](./quickstart.md) validation: all seven automated-style checks (§1–§7) and the five manual read-through items; record each result — SC-001 through SC-005 evidence.
- [X] T015 Final gates: `bun run verify` green (sanity — no source changes expected anywhere except `src/gui/README.md`, which no gate reads); `git status --porcelain` scope = `README.md`, `README.ru.md`, `src/gui/README.md`, `specs/011-rewrite-readme/**` only (spec FR-011).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — start immediately.
- **Foundational (Phase 2)**: depends on Phase 1 baseline; BLOCKS all user stories (drift guard).
- **User Stories (Phases 3–5)**: strictly sequential — US1 patches both files, US2 rewrites README.md (absorbing US1's statement), US3 mirrors US2's result into README.ru.md. Same-file work forbids interleaving.
- **Polish (Phase 6)**: depends on all user stories; T013 is safe any time after US1 but lands last to keep the diff review simple.

### User Story Dependencies

- **US1 (P1)**: independent — two surgical section patches; the only prerequisite is Phase 2.
- **US2 (P2)**: consumes US1's corrected statement verbatim (research §R4); rewrites README.md wholesale.
- **US3 (P3)**: mirrors US2's result; cannot start before US2's T008/T009 checkpoint.

### Parallel Opportunities

- Within US1: T003 and T004 are [P] — different files, identical contract source.
- Within Phase 6: T013 is [P] against nothing else pending; T014 and T015 run after all edits.
- Everything else is sequential by design (shared files).

---

## Parallel Example: User Story 1

```bash
# Both files' install sections derive from one frozen contract source:
Task: "T003 [US1] statement fix in README.md (contracts/readme-structure.md §2 EN)"
Task: "T004 [P] [US1] statement fix in README.ru.md (contracts/readme-structure.md §2 RU)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 baseline → Phase 2 drift guard
2. Phase 3: T003 + T004 (parallel) → T005 checkpoint
3. **STOP and VALIDATE**: quickstart.md §2 — the misinstall fix is live in both languages; safe to stop here if the rewrite is postponed.

### Incremental Delivery

1. US1 → misinstall risk closed (MVP)
2. US2 → English user guide (validate: volume + forbidden-content + read-through)
3. US3 → Russian mirror (validate: parity + statement)
4. Phase 6 → gui/README accuracy + full quickstart record + final gates

### Notes

- No automated test tasks: the spec requests none; quickstart.md is the validation artifact (framed as checkpoint tasks T005/T009/T012/T014).
- Volume metric is binding at >60% cut (≤202 lines), target ≤200 (clarification Q2); exceeding 200 is acceptable only if FR-004's required content cannot fit — record the reason in the checkpoint if it happens.
- Historical spec records (`specs/**` except `specs/011-rewrite-readme/`) are never edited.
