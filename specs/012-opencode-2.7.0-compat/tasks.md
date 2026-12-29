---

description: "Tasks for the OpenCode 2.7.0 compatibility update and 0.9.0 release"
---

# Tasks: Upgrade to the Latest OpenCode Host Contract and Release It (2.7.0)

**Input**: Design documents from `/specs/012-opencode-2.7.0-compat/`

**Prerequisites**: [plan.md](./plan.md) · [spec.md](./spec.md) · [research.md](./research.md) · [data-model.md](./data-model.md) · [contracts/platform-compat.md](./contracts/platform-compat.md) · [quickstart.md](./quickstart.md)

**Tests**: No new test tasks — the spec requests no new suites (FR-009 instead requires every existing gate to stay green with zero skips). Manual validation on Desktop 2.7.0 is defined in [quickstart.md](./quickstart.md) and referenced by the tasks below.

**Organization**: Tasks are grouped by user story (US1 P1 → US2 P2 → US3 P3). The code change surface is intentionally tiny: one dependency pin, one lockfile, one manifest version, three docs files — `src/**/*.ts` and `tests/**` are expected to remain untouched. This feature adds what spec 009 did not have: the release sequence (commit → push → `npm publish` → registry verification), owned by FR-010/FR-011/SC-006 and executed in the Polish phase after full validation.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Exact file paths / commands in descriptions

## Path Conventions

Single project at repository root: `src/`, `tests/`, `scripts/`, `package.json`, `bun.lock`.

---

## Phase 1: Setup

**Purpose**: Guard against the target moving under our feet, and put the validation environment on the target release before any work starts.

- [X] T001 Confirm the npm `latest` dist-tag of `@opencode/plugin` is still `2.7.0` (`npm view @opencode/plugin dist-tags.latest`) and that OpenCode Desktop v2.7.0 remains the newest host release (`https://api.github.com/repos/anomalyco/opencode/releases`, latest non-prerelease tag); if either moved since research §R1 (2026-12-29), STOP and re-run the research §R1 tarball diff on the new pair and retarget with user approval before any other task. → RESULT 2026-12-29: `latest` = 2.7.0, newest stable = v2.7.0 — target holds.
- [X] T002 Update the local OpenCode Desktop / `opencode2` to **2.7.0** (currently v2.6.6, research §R3/§R8) and confirm `opencode2 --version` → `2.7.0`; the manual smoke (T009, T010, T011) is invalid on any other host release (contracts/platform-compat.md → "Host compatibility contract": exactly one supported release). → RESULT 2026-12-29: `opencode2 upgrade 2.7.0` → "already installed"; `opencode2 --version` → v2.7.0 (the app auto-updated since research).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Move the host-contract pin, stamp the release version, and prove the toolchain is green on it — no user story can be validated until this holds.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 Update `package.json`: set `dependencies["@opencode/plugin"]` from `"2.6.4"` to `"2.7.0"` (exact pin, no range) and `version` from `"0.8.1"` to `"0.9.0"` — canonical values in data-model.md → `Host dependency pin.dependencies["@opencode/plugin"]`, `Host dependency pin.version`, `Host compatibility record.Package version`, `Host compatibility record.Host-contract package pin` (research §R1, §R5).
- [X] T004 Run `bun install` to regenerate `bun.lock` against the new pin; confirm the lock resolves `@opencode/plugin@2.7.0` and transitive `effect` stays `4.1.0` (research §R1). → RESULT 2026-12-29: lock resolves `@opencode/plugin@2.7.0`, siblings 2.7.0, `effect` 4.1.0.
- [X] T005 Update `src/gui/manifest/plugin.toml`: `version` from `"0.8.1"` to `"0.9.0"` (parity enforced by `scripts/check-package.ts`); `contract` stays `"1.21"` — declared-minimum rule, additive-only vendor delta (research §R4; data-model.md → `Host compatibility record.Host GUI contract (declared)`, `Host compatibility record.Locations`).
- [X] T006 Run `bun run verify` (dual `tsc --noEmit`, Biome, dependency-cruiser, Vitest, GUI build) — expected: all green with **zero source edits** and **zero skipped/disabled checks** (FR-002, FR-009, SC-002). If a new type error appears, it is contract drift through the bumped `@opencode/schema`/`@opencode/client` re-exports of `Rpc`/`Plugin`/`PluginOptions` (research §R2): scope the fix to those types under FR-003, add no new dependencies, then re-run until green. → RESULT 2026-12-29: all green, **zero source edits**, zero skips — typecheck ×2, Biome 110 files, depcruise 54 modules / 0 violations, Vitest **530/530**, build emitted. §R2 "no drift" prediction confirmed.

**Checkpoint**: Pin moved to `@opencode/plugin@2.7.0`, release stamped `0.9.0`, lockfile regenerated, all automated gates green — user story validation can begin.

---

## Phase 3: User Story 1 — Pill works on the latest OpenCode Desktop (Priority: P1) 🎯 MVP

**Goal**: The plugin loads and fully works on OpenCode Desktop 2.7.0: pill, refresh, dialog — identical to 0.8.1.

**Independent Test**: [quickstart.md](./quickstart.md) §"Install against the repository" — install the repo build on Desktop 2.7.0 and observe pill/refresh/dialog.

### Implementation for User Story 1

- [X] T007 [US1] Run `bun run pack:check` — exports map + tarball invariants must pass with **zero script edits** (contracts/platform-compat.md → "Package manifest contract"). → RESULT 2026-12-29: pass, 69 files.
- [X] T008 [P] [US1] Run `bun run fixtures:build` to rebuild `tests/fixtures/plugin` for the scenario matrix.
- [X] T009 [US1] Manual smoke on Desktop 2.7.0 per [quickstart.md](./quickstart.md) §"Install against the repository": point `opencode.json(c)` at the repository, restart Desktop 2.7.0, verify the plugin loads with no legacy-format or contract warnings and a fresh install reaches a visible pill with data within 2 minutes (SC-001, FR-001). → DONE 2026-12-29: user confirmed — plugin loads, pill renders with data, no warnings («все хорошо»).
- [X] T010 [US1] Run the spec 007 scenario matrix on Desktop 2.7.0 ([quickstart.md](./quickstart.md) §"Scenario matrix", details in [../007-opencode-2.6.0-compat/quickstart.md](../007-opencode-2.6.0-compat/quickstart.md)): states / dialog / refresh control / scheduling / secrets — expect behavior **identical** to 0.8.1 (SC-004); if any capability cannot be restored identically, apply the FR-008 degradation contract (pill explicit error state, dialog still opens with error details, host UI stable). → DONE 2026-12-29: user confirmed — behavior identical to 0.8.1, zero regressions; FR-008 degradation path never triggered.

**Checkpoint**: User Story 1 independently validated on Desktop 2.7.0.

---

## Phase 4: User Story 2 — Upgrade preserves user setup (Priority: P2)

**Goal**: Updating from 0.8.1 keeps user options and the one-pill/one-schedule lifecycle; removal leaves nothing.

**Independent Test**: [quickstart.md](./quickstart.md) §"Upgrade path" — configure 0.8.1, update to the repo build, verify option + lifecycle.

### Implementation for User Story 2

**Note**: T011 and T012 share one Desktop 2.7.0 environment — run sequentially even though they check different requirements.

- [X] T011 [US2] Upgrade-path check per [quickstart.md](./quickstart.md) §"Upgrade path": on a Desktop 2.7.0 profile install published **0.8.1** with `refreshIntervalSeconds: 300`, update to this repository's build, restart — the option is still in effect (cadence follows 300 s, not the 180 s default — FR-005, SC-003) and exactly **one** pill and one refresh schedule exist per window across several restarts/reloads (FR-006). → DONE 2026-12-29: user confirmed — option preserved through the update, one pill/one schedule («Да, проверил — работает»).
- [X] T012 [US2] Run `bun run lifecycle:check /absolute/path/to/opencode-limits-pill` — `plugin add` → `plugin update` → `plugin remove` against `opencode2` 2.7.0, and after `remove` no pill, dialog, or background refresh remains (FR-007). Known constraint from spec 009's implementation (recorded in its tasks.md): the CLI accepts npm/Git specifiers for `plugin add` — a local repository path is wired via the opencode.json(c) config entry; the full registry cycle against the published 0.9.0 happens post-publish in T021. → RESULT 2026-12-29 (pre-publish extent): `plugin add` of a local path rejected by the 2.7.0 CLI ("Plugin target must be an npm registry package or Git package specifier") — constraint still holds, config untouched; the repo build itself validated via the config entry in T009–T011; full registry cycle deferred to T021 as planned.

**Checkpoint**: User Story 2 independently validated; upgrade and removal paths intact on Desktop 2.7.0.

---

## Phase 5: User Story 3 — Users know which release serves their host and receive it via the registry (Priority: P3)

**Goal**: The docs name exactly OpenCode Desktop 2.7.0 with the pinned fallback matrix, and the release is committed, pushed, and published with full traceability.

**Independent Test**: [quickstart.md](./quickstart.md) §"Supported-platform statement" (grep validation) + §"Release sequence" (registry verification).

**⚠️ Sequencing**: docs edits (T013–T015) may be prepared in parallel with US1/US2, but T016 (statement validation) may only finalize after US1+US2 validation passes — SC-005 requires the statement to match what was actually tested. The release tasks themselves live in Phase 6 and additionally require the full quickstart pass (T017) — research §R8 invariant 1: publication never precedes verification.

### Implementation for User Story 3

- [X] T013 [P] [US3] Update `README.md` statement block (currently lines 36–41, "The current release (0.8.0) works on **OpenCode Desktop 2.6.4**…"): current release **0.9.0** verified against **OpenCode Desktop 2.7.0** via `@opencode/plugin@2.7.0`; fallback list gains the 2.6.5–2.6.7 range — Desktop 2.6.4–2.6.7 → `opencode2 plugin add opencode-limits-pill@0.8.1`; 2.6.3 → 0.7.0; 2.6.0–2.6.2 → 0.6.0; 2.5.1 → 0.5.0; the stale "0.8.0" version name must not survive — canonical content in data-model.md → `Host compatibility record.Verified host release`, `Host compatibility record.Fallback mapping`, `Host compatibility record.Locations` (FR-012, research §R7). → DONE 2026-12-29 (validation T016 pending US1+US2).
- [X] T014 [P] [US3] Update `README.ru.md` statement block (currently lines 37–42, «Текущий релиз (0.8.0)…»): mirror T013 exactly in Russian, same data-model.md attributes, same stale-version fix (FR-012). → DONE 2026-12-29.
- [X] T015 [P] [US3] Update `src/gui/README.md` line 3: "The desktop interface half for OpenCode Desktop 2.6.4" → Desktop 2.7.0 (data-model.md → `Host compatibility record.Locations`); line 40's "(1.21)" stays — it describes the hand-curated mirrored surface (research §R4). → DONE 2026-12-29.
- [X] T016 [US3] Run the grep validation in [quickstart.md](./quickstart.md) §"Supported-platform statement": exactly 2.7.0 named as supported everywhere, fallback matrix present including the Desktop 2.6.4–2.6.7 → 0.8.1 line, no file still presents 2.6.4 (or "0.8.0" as current release) as current (FR-012, SC-005). Only after US1+US2 pass. → RUN 2026-12-29 after US1+US2: pass — both READMEs name 0.9.0 / Desktop 2.7.0, full fallback matrix present, no stale "0.8.0"/"2.6.4"-as-current claims; `src/gui/README.md` line 3 = 2.7.0.

**Checkpoint**: Statement matches the tested release; US3's docs half done. Release half (FR-010/FR-011) executes in Phase 6 after full validation.

---

## Phase 6: Polish & Cross-Cutting Concerns (incl. Release Sequence)

**Purpose**: Final end-to-end validation pass, then the release itself — strictly in this order (contracts/platform-compat.md → "Release contract").

- [X] T017 Run the full [quickstart.md](./quickstart.md) top-to-bottom (all sections, including a final `bun run verify`) and confirm its success-criteria mapping table — SC-001…SC-006 prerequisites all satisfied with zero skipped checks. This is the gate for the release tasks below. → CLOSED 2026-12-29: setup guard 2.7.0, `bun install`/`verify`/`pack:check`/`fixtures:build`/statement grep all green (final verify: typecheck ×2, Biome 110 files, depcruise 0 violations, Vitest 530/530, build; pack:check 69 files); visual sections covered by the T009–T011 user confirmations the same day. SC-001…SC-005 satisfied; SC-006 completes with the release sequence (T018–T021).
- [X] T018 Create the release commit on `main`: stage **only** `package.json`, `bun.lock`, `README.md`, `README.ru.md`, `src/gui/README.md`, `src/gui/manifest/plugin.toml` — nothing else; the uncommitted bug-workflow infrastructure (`.opencode/commands/speckit.bug.*`, `.specify/extensions*`) must stay out (spec Edge Case 6; data-model.md → `Release record.Release commit`). Message per line-model precedent: `feat: target OpenCode Desktop 2.7.0 via @opencode/plugin 2.7.0 (0.9.0)`. → DONE 2026-12-29: `f03b801`, 6 files changed (+17/−15); infra stayed out. Spec artifacts committed separately (`124f1d2`, 8 files) per user choice.
- [X] T019 Run `git push origin main` — publishes the release commit **and** the prior local commit `cc3625f` (`limits-fresh-session-error` fix; FR-010, data-model.md → `Release record.Pushed state`); confirm `git status -sb` → `## main...origin/main` with no ahead count. → DONE 2026-12-29: `11a9d10..124f1d2 main -> main`; `## main...origin/main` clean.
- [X] T020 Run `bun run verify` once more immediately before publishing (guarantees `dist/gui/` is built from the release commit — `dist/` is gitignored, research §R8), then `npm publish` (maintainer credentials; 2FA/OTP may prompt; FR-011, data-model.md → `Release record.Published version`). → DONE 2026-12-29: verify green, `+ opencode-limits-pill@0.9.0` published (69 files, tag `latest`); registry made it visible after ~7 min of processing (origin-registry check confirmed propagation).
- [X] T021 Registry verification per [quickstart.md](./quickstart.md) §"Release sequence" step 4–5: `npm view opencode-limits-pill dist-tags.latest` → `0.9.0`; `bun run lifecycle:check opencode-limits-pill@0.9.0` — add → update → remove all succeed on Desktop 2.7.0 (closes the T012 pre-publish extent); re-run the statement grep against the pushed state — published description and public history agree (FR-011, SC-006, data-model.md → `Release record.Registry verification`). → DONE 2026-12-29 with host-side findings: `dist-tags.latest` = 0.9.0; published metadata pins `@opencode/plugin@2.7.0`; `plugin add opencode-limits-pill@0.9.0` installed the registry artifact and wrote the config entry; removal verified at config level (`plugins: []` after `plugin remove "opencode-limits-pill@0.9.0"` — exact-literal specifier required). **Host 2.7.0 CLI quirks (not plugin defects, recorded like spec 009's)**: `plugin update <specifier>` errors "Plugin is not configured" even right after `add` wrote exactly that string; bare-id `update`/`remove` do not match specifier-form config entries; `plugin list` is inconsistent (shows cached-but-unconfigured installs, then "No plugins found" for a configured one). Statement grep re-passed on the pushed state. User's machine left on the published 0.9.0 (their earlier repo-path smoke entry was replaced by `add`). Upstream report of the CLI quirks: [anomalyco/opencode#77190](https://github.com/anomalyco/opencode/issues/77190).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — start immediately; T002 blocks all manual validation.
- **Foundational (Phase 2)**: T003 → T004 → T005 → T006 (pin, then lockfile, then manifest stamp, then gates). BLOCKS all user stories.
- **User Stories (Phase 3–5)**: all depend on Phase 2; US1 and US2 are logically independent but share one Desktop 2.7.0 environment — run sequentially in practice (US1 first, MVP).
- **US3 (Phase 5)**: docs edits may be prepared in parallel with US1/US2; T016 finalizes only after US1+US2 pass.
- **Polish (Phase 6)**: T017 depends on all user stories; the release tasks T018 → T019 → T020 → T021 are strictly sequential and gated on T017 (research §R8 invariant 1; release contract invariant 1).

### User Story Dependencies

- **US1 (P1)**: starts after Phase 2 — no story dependencies. MVP.
- **US2 (P2)**: starts after Phase 2 — no story dependencies (shares the Desktop environment with US1 in practice).
- **US3 (P3)**: content independent; finalization and the release sequence gated on US1+US2 + T017.

### Within Each User Story

- US1: T007 ∥ T008 (independent commands), then T009, then T010.
- US2: T011 → T012 (shared environment).
- US3: T013 ∥ T014 ∥ T015 (different files), then T016.

### Parallel Opportunities

- T007 + T008 (independent commands, no shared state).
- T013 + T014 + T015 (three different files).
- US3 docs editing can overlap US1/US2 execution (finalization cannot).

---

## Parallel Example: User Story 3 docs edits

```bash
# Three files, no overlap — launch together:
Task: "Update README.md statement block to 0.9.0 / Desktop 2.7.0 + fallback matrix (T013)"
Task: "Update README.ru.md statement block (T014)"
Task: "Update src/gui/README.md line 3 (T015)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 (T001–T002) → Phase 2 (T003–T006) — pin moved, release stamped, gates green.
2. Phase 3 (T007–T010) — plugin proven on Desktop 2.7.0.
3. **STOP and VALIDATE**: US1 verified independently.

### Release Minimum (this feature differs from a feature-add)

FR-009/FR-012/SC-005/SC-006 make the statement and the release record publish-blocking: a
publishable 0.9.0 requires **all three stories** plus T017 — US1 (works on 2.7.0) + US2
(upgrade/removal intact) + US3 (statement accurate) + full quickstart pass. Do not
publish after US1 alone; do not publish before the push (release contract invariant 2:
`latest` must correspond to source reachable from the public history).

### Notes

- `src/**/*.ts` and `tests/**` are expected untouched end-to-end; any edit there is
  contract drift handled inside T006 (FR-003), not new design.
- Commit after each task or logical group; stop at any checkpoint to validate the story.
- The release tasks (T018–T021) touch the public repository and the npm registry —
  both are irreversible-ish public actions; run them only after T017 and with the user's
  explicit go-ahead at that checkpoint.
