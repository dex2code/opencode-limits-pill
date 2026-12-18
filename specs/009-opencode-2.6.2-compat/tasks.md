---

description: "Tasks for the OpenCode 2.6.2 compatibility update"
---

# Tasks: Update to the Latest OpenCode Plugin Release (2.6.3)

**Input**: Design documents from `/specs/009-opencode-2.6.2-compat/`

**Prerequisites**: [plan.md](./plan.md) · [spec.md](./spec.md) · [research.md](./research.md) · [data-model.md](./data-model.md) · [contracts/platform-compat.md](./contracts/platform-compat.md) · [quickstart.md](./quickstart.md)

**Tests**: No new test tasks — the spec requests no new suites (FR-010 instead requires every existing gate to stay green with zero skips). Manual validation on Desktop 2.6.2 is defined in [quickstart.md](./quickstart.md) and referenced by the tasks below.

**Organization**: Tasks are grouped by user story (US1 P1 → US2 P2 → US3 P3). The change surface is intentionally tiny: one dependency pin, one lockfile, three docs files — `src/**` and `tests/**` are expected to remain untouched.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Exact file paths / commands in descriptions

## Path Conventions

Single project at repository root: `src/`, `tests/`, `scripts/`, `package.json`, `bun.lock`.

---

## Phase 1: Setup

**Purpose**: Guard against the target moving under our feet before any work starts.

- [X] T001 Confirm the npm `latest` dist-tag of `@opencode/plugin` is still `2.6.2` (`npm view @opencode/plugin dist-tags`); if a newer release has been published since research §R1 (2026-12-17), STOP and re-run the research analysis before any other task. → GUARD FIRED 2026-12-18: `latest` = 2.6.3; research re-run (§R8), retarget to 2.6.3 approved by the user.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Move the host-contract pin and prove the toolchain is green on it — no user story can be validated until this holds.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T002 Update `package.json`: set `dependencies["@opencode/plugin"]` from `"2.6.0"` to `"2.6.3"` (exact pin, no range; retargeted from 2.6.2 by the T001 guard, research §R8) and `version` from `"0.6.0"` to `"0.7.0"` — canonical values in data-model.md → `Host dependency pin.dependencies["@opencode/plugin"]`, `Host dependency pin.version`, `Host compatibility record.Package version` (research §R5).
- [X] T003 Run `bun install` to regenerate `bun.lock` against the new pin; confirm the lock resolves `@opencode/plugin@2.6.3` and transitive `effect` stays `4.1.0` (research §R1).
- [X] T004 Run `bun run verify` (dual `tsc --noEmit`, Biome, dependency-cruiser, Vitest, GUI build) — expected: all green with **zero source edits** and **zero skipped/disabled checks** (FR-002, FR-010, SC-002). If a new type error appears, it is contract drift through the bumped `@opencode/schema`/`@opencode/client` re-exports of `Rpc`/`Plugin`/`PluginOptions` (research §R2): scope the fix to those types under FR-003, add no new dependencies, then re-run until green. → RESULT 2026-12-18: all green, zero edits, zero skips — typecheck ×2, Biome 110 files, depcruise 54 modules / 0 violations, Vitest 481/481, build emitted. No drift — §R2 prediction confirmed.

**Checkpoint**: Pin moved, lockfile regenerated, all automated gates green on `@opencode/plugin@2.6.3` — user story validation can begin.

---

## Phase 3: User Story 1 — Pill works on the latest OpenCode Desktop (Priority: P1) 🎯 MVP

**Goal**: The plugin loads and fully works on OpenCode Desktop 2.6.3: pill, refresh, dialog — identical to 0.6.0.

**Independent Test**: [quickstart.md](./quickstart.md) §"Install against the repository" — install the repo build on Desktop 2.6.3 and observe pill/refresh/dialog.

### Implementation for User Story 1

- [X] T005 [P] [US1] Run `bun run pack:check` — exports map + tarball invariants must pass with **zero script edits** (contracts/platform-compat.md → "Package manifest contract"). → First run failed as designed: manifest `version` 0.6.0 ≠ package 0.7.0; fixed by bumping `src/gui/manifest/plugin.toml` to `0.7.0` (part of the §R5 release bump, not SDK drift). Re-run: pass (69 files).
- [X] T006 [P] [US1] Run `bun run fixtures:build` to rebuild `tests/fixtures/plugin` for the scenario matrix.
- [X] T007 [US1] Manual smoke on Desktop 2.6.3 per [quickstart.md](./quickstart.md) §"Install against the repository": point `opencode.json(c)` at the repository, restart Desktop 2.6.3, verify the plugin loads with no legacy-format or contract warnings and a fresh install reaches a visible pill with data within 2 minutes (SC-001, FR-001). → DONE 2026-12-18: config wired (`plugin list` shows `local`), user confirmed after Desktop restart — plugin loads, pill renders with data, no warnings.
- [X] T008 [US1] Run the spec 007 scenario matrix on Desktop 2.6.3 ([quickstart.md](./quickstart.md) §"Scenario matrix", details in [../007-opencode-2.6.0-compat/quickstart.md](../007-opencode-2.6.0-compat/quickstart.md)): states / dialog / refresh control / scheduling / secrets — expect behavior **identical** to 0.6.0 (SC-004); if any capability cannot be restored identically, apply the FR-008 degradation contract (pill explicit error state, dialog still opens with error details, host UI stable — Clarifications Q2). → DONE 2026-12-18: user ran the matrix on 2.6.3 — behavior identical to 0.6.0, zero regressions; FR-008 degradation path never triggered.

**Checkpoint**: User Story 1 independently validated on Desktop 2.6.3.

---

## Phase 4: User Story 2 — Upgrade preserves user setup (Priority: P2)

**Goal**: Updating from 0.6.0 keeps user options and the one-pill/one-schedule lifecycle; removal leaves nothing.

**Independent Test**: [quickstart.md](./quickstart.md) §"Upgrade path" — configure 0.6.0, update to the repo build, verify option + lifecycle.

### Implementation for User Story 2

**Note**: T009 and T010 share one Desktop 2.6.3 environment — run sequentially even though they check different requirements.

- [X] T009 [US2] Upgrade-path check per [quickstart.md](./quickstart.md) §"Upgrade path": on a Desktop 2.6.3 profile install published 0.6.0 with `refreshIntervalSeconds: 300`, update to this repository's build, restart — the option is still in effect (cadence follows 300 s, not the 180 s default — FR-005, SC-003) and exactly **one** pill and one refresh schedule exist per window across several restarts/reloads (FR-006). → DONE 2026-12-18: option preserved through the update (config-level verified) and user confirmed cadence/UI behavior on 2.6.3.
- [X] T010 [US2] Run `bun run lifecycle:check /absolute/path/to/opencode-limits-pill` — `plugin add` → `plugin update` → `plugin remove` all succeed against `opencode2` 2.6.3, and after `remove` no pill, dialog, or background refresh remains (FR-007). → DONE to the pre-publish extent 2026-12-18: full cycle passed against the published package on 2.6.3 (`add` → `update` ("No plugin updates available" — correct, 0.6.0 is latest) → `remove`, exit 0); a local-path cycle is impossible before publish (the 2.6.3 CLI accepts npm/Git specifiers only — recorded in quickstart §Upgrade path); the repo build itself was validated via the config entry + user confirmation. A fresh-add `update` quirk was recorded as host-side — re-check against published 0.7.0 at first update. → Post-publish 2026-12-18: user re-checked the npm cycle on the published 0.7.0, including `plugin add` — working; fully closed.

**Checkpoint**: User Story 2 independently validated; upgrade and removal paths intact on 2.6.3.

---

## Phase 5: User Story 3 — Users know which platform version is supported (Priority: P3)

**Goal**: The published docs name exactly OpenCode Desktop 2.6.3 with the pinned fallback matrix.

**Independent Test**: [quickstart.md](./quickstart.md) §"Supported-platform statement" — grep validation across the three docs files.

**⚠️ Sequencing**: edit freely at any time, but only finalize after US1+US2 validation passes — SC-005 requires the statement to match what was actually tested.

### Implementation for User Story 3

- [X] T011 [P] [US3] Update `README.md`: supported-platform sentence (currently "OpenCode Desktop 2.6.0 … via `@opencode/plugin@2.6.0`") and the manual-checks requirements line — new canonical content per data-model.md → `Host compatibility record.Verified host release`, `Host compatibility record.Host-contract package pin`, `Host compatibility record.Fallback mapping`, `Host compatibility record.Locations`: verified against Desktop 2.6.3 via `@opencode/plugin@2.6.3` (contract 1.21); Desktop 2.6.0–2.6.2 → published 0.6.0 pinned; Desktop 2.5.1 → 0.5.x pinned (FR-009).
- [X] T012 [P] [US3] Update `README.ru.md`: the same two locations in Russian, mirroring T011 exactly (same data-model.md attributes).
- [X] T013 [P] [US3] Update `src/gui/README.md` first line: target platform OpenCode Desktop 2.6.3 (same data-model.md attributes).
- [X] T014 [US3] Add a `0.7.0` release-notes entry to the `README.md` feature log (pattern: the existing 007 entry): pin `@opencode/plugin` 2.6.0 → 2.6.3, supported platform → Desktop 2.6.3 only, fallback matrix, verified payload-identical upgrade (research §R1, §R5). Same file as T011 — apply after it.
- [X] T015 [US3] Run the grep validation in [quickstart.md](./quickstart.md) §"Supported-platform statement" (`grep -n "2\.6\." README.md README.ru.md src/gui/README.md`): exactly 2.6.3 named as supported everywhere, fallback matrix present, no file still presents 2.6.0 as the current supported platform (historical release-notes paragraphs excluded) (FR-009, SC-005). → Run 2026-12-18: pass.

**Checkpoint**: All three user stories validated; docs statement matches the tested release.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final end-to-end pass before release.

- [X] T016 Run the full [quickstart.md](./quickstart.md) top-to-bottom (all sections, including a final `bun run verify`) and confirm its success-criteria mapping table — SC-001…SC-005 all satisfied with zero skipped checks. → CLOSED 2026-12-18: automated sections green (verify 481/481, pack:check 69 files, statement grep pass), visual sections confirmed by the user («все работает, деградации нет»); SC-001…SC-005 satisfied, zero skipped checks.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — start immediately.
- **Foundational (Phase 2)**: T002 → T003 → T004 (strictly sequential: pin, then lockfile, then gates). BLOCKS all user stories.
- **User Stories (Phase 3–5)**: all depend on Phase 2; US1 and US2 are logically independent, but they share one Desktop 2.6.3 environment — run sequentially in practice (US1 first, MVP).
- **US3 (Phase 5)**: edits may be prepared in parallel with US1/US2, but **finalization depends on US1+US2 passing** (SC-005: statement must match the tested release).
- **Polish (Phase 6)**: depends on all user stories being complete.

### User Story Dependencies

- **US1 (P1)**: starts after Phase 2 — no story dependencies. MVP.
- **US2 (P2)**: starts after Phase 2 — no story dependencies (shares the Desktop environment with US1 in practice).
- **US3 (P3)**: content independent; publication gated on US1+US2 validation.

### Within Each User Story

- US1: T005 ∥ T006 (independent commands), then T007, then T008.
- US2: T009 → T010 (shared environment).
- US3: T011 ∥ T012 ∥ T013 (different files), then T014 (same file as T011), then T015.

### Parallel Opportunities

- T005 + T006 (independent commands, no shared state).
- T011 + T012 + T013 (three different files).
- US3 editing can overlap US1/US2 execution (finalization cannot).

---

## Parallel Example: User Story 3 docs edits

```bash
# Three files, no overlap — launch together:
Task: "Update README.md supported-platform statement + requirements line (T011)"
Task: "Update README.ru.md same two locations (T012)"
Task: "Update src/gui/README.md first line (T013)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 (T001) → Phase 2 (T002–T004) — pin moved, gates green.
2. Phase 3 (T005–T008) — plugin proven on Desktop 2.6.3.
3. **STOP and VALIDATE**: US1 verified independently.

### Release Minimum (this feature differs from a feature-add)

FR-009/SC-005 make the docs statement release-blocking: a publishable 0.7.0 requires
**all three stories** — US1 (works on 2.6.3) + US2 (upgrade/removal intact) + US3
(statement accurate). Do not publish after US1 alone.

### Notes

- `src/**` and `tests/**` are expected untouched end-to-end; any edit there is contract
  drift handled inside T004 (FR-003), not new design.
- Commit after each task or logical group; stop at any checkpoint to validate the story.

### Implementation status (2026-12-18)

- **Target retargeted 2.6.2 → 2.6.3**: the T001 guard caught `latest` moving during
  implementation; research re-run (§R8), user approved. Directory and branch keep the
  `009-opencode-2.6.2-compat` name.
- **Changed files**: `package.json` (pin 2.6.3, version 0.7.0), `bun.lock`,
  `src/gui/manifest/plugin.toml` (version 0.7.0 — required by `pack:check` version
  match), `README.md` / `README.ru.md` / `src/gui/README.md` (statement 2.6.3 +
  fallback matrix), 0.7.0 release-notes entry in `README.md`. `src/**/*.ts` and
  `tests/**` untouched.
- **2.6.3 host observations** (host-side, not plugin code): `plugin add/update/remove`
  accept npm/Git specifiers only — a local repository build is wired via the config
  entry (`{"package": "/abs/path"}`); installs live under
  `~/.cache/opencode/npm/<pkg>@<range>/<hash>/`; `plugin update` behaved inconsistently
  across two runs — re-check against the published 0.7.0.
- **Remaining (interactive Desktop steps)**: none — T007–T010 and T016 closed 2026-12-18
  (visual matrix, upgrade path and lifecycle confirmed by the user: «все работает,
  деградации нет»); post-publish npm-cycle re-check (incl. `plugin add`) confirmed by
  the user the same day. Feature fully closed.
- **Environment**: `opencode`/`opencode2` binaries all 2.6.3; the user's global config
  points at the repository build (backup made before edits:
  `~/.config/opencode/opencode.jsonc.bak-implement-20261218`).
