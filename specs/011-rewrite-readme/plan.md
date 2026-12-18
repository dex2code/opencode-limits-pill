# Implementation Plan: Rewrite README for Users

**Branch**: `011-rewrite-readme` | **Date**: 2026-12-18 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/011-rewrite-readme/spec.md`

## Summary

Documentation-only feature with two deliverables:

1. **Supported-platform statement fix** — the README claims Desktop 2.6.3 via
   `@opencode/plugin@2.6.3`, but the published release (0.8.0, npm `latest`) depends on
   `@opencode/plugin` 2.6.4, i.e. targets OpenCode Desktop 2.6.4. The statement is
   corrected and, per the established 009 pattern, names exactly one current host release
   and maps every older host release to the pinned plugin line that serves it — now with
   a ready-to-run versioned install command per line (clarification Q3): Desktop 2.6.3 →
   0.7.0, Desktop 2.6.0–2.6.2 → 0.6.0, Desktop 2.5.1 → 0.5.0.
2. **README rewrite for the ordinary user** — README.md and README.ru.md are rewritten in
   plain language around user-relevant content only (what the pill shows, supported
   providers as a summary table with one pill-text example per row, install/update/remove,
   refresh-interval configuration, pill states, failure meaning). Maintainer-only content
   (strict validation rules, credential chains, failure-code tables, architecture and
   dependency rules, local testing/fixture instructions, dev scripts, verification-state
   log) leaves both files; it already lives canonically in the module READMEs, AGENTS.md,
   and specs. Volume: binding metric a >60% cut from ~505 lines, target ≤200 lines
   (clarification Q2). One-line host-version accuracy fix in `src/gui/README.md`
   (FR-006). No runtime code changes, no version bump (FR-011).

## Technical Context

**Language/Version**: Markdown documents only; no runtime code changes. Repository
toolchain unchanged (Node.js >= 22.12, Bun 1.4.5) and not exercised by this feature.

**Primary Dependencies**: none added. Fact-checking uses `npm view` against the public
npm registry (no install, no new packages — Constitution: minimal dependencies).

**Storage**: N/A — documents in the repository; no persistence.

**Testing**: no automated suites apply. Validation is the quickstart checklist
([quickstart.md](./quickstart.md)): registry fact checks (`npm view`), line-count metric
(`wc -l`), forbidden-content greps, preservation checks (language switcher, MIT),
structure-parity check between the two language files, and novice-user read-through
scenarios. `bun run verify` is unaffected (no source changes) and stays the repo gate.

**Target Platform**: N/A — this is a documentation change. The rewritten statement names
OpenCode Desktop **2.6.4** (Psychoscript GUI contract via `@opencode/plugin@2.6.4`) as
the host of release 0.8.0; no plugin behavior is claimed or changed.

**Project Type**: documentation-only change to a single npm package (OpenCode Desktop
plugin). No source, test, build, or manifest changes.

**Performance Goals**: N/A (static documents).

**Constraints**: FR-001–FR-011. Scope locked to README.md, README.ru.md, and the single
FR-006 accuracy line in src/gui/README.md (FR-011). Every factual claim must trace to a
current source (FR-008); nothing invented. Language switcher and MIT license preserved
(FR-010). Historical spec records untouched.

**Scale/Scope**: 2 rewritten documents (README.md ~505 → target ≤200 lines; README.ru.md
~461 → mirror), 1 accuracy line in src/gui/README.md, 4 feature artifacts (this plan,
research, data model, contract, quickstart). No package.json change.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Verdict | Evidence |
|---|-----------|---------|----------|
| 1 | I. SOLID Design | PASS | No runtime unit is touched, so no unit gains a second reason to change. The documents themselves stay single-purpose: README.md/README.ru.md serve only the plugin user; maintainer guidance remains in its own documents (module READMEs, AGENTS.md) instead of being mixed into the user guide. |
| 2 | II. Modular Architecture | PASS | No imports, no dependency-graph changes; `depcruise`, `tsconfig*`, and all module boundaries are untouched. Documentation follows the existing module layout: per-module docs stay per module (src/core/README.md, src/server/README.md, src/gui/README.md, src/providers/README.md), the top-level files serve the top-level audience. |
| 3 | III. Extensibility and Reuse | PASS | No new abstractions or shared code. Reuse happens through existing stable documents: the rewrite links to module READMEs and specs rather than duplicating their content; the per-provider detail stays canonical in specs 002/003/004. |
| 4 | IV. Self-Documenting Code | PASS | This feature exists to repair Principle IV: the platform statement went stale against the published manifest (a recorded defect — Constitution IV names stale documentation a defect). The change updates every document that carries a host-platform claim in the same change (README.md, README.ru.md, src/gui/README.md), keeps dated spec records intact, and adds no undocumented content. |
| 5 | V. Simplicity and Readability | PASS | The simplest design that satisfies the spec: no new validation scripts or tooling — checks are one-line shell commands (`npm view`, `wc -l`, `grep`, `diff`); no speculative sections; the canonical section contract ([contracts/readme-structure.md](./contracts/readme-structure.md)) is a flat list both language files implement. YAGNI: nothing is added "for later" sections. |

**Gates**: PASS — no violations to justify. Re-checked after Phase 1 design: the data
model ([data-model.md](./data-model.md)), the section contract
([contracts/readme-structure.md](./contracts/readme-structure.md)), and the validation
guide ([quickstart.md](./quickstart.md)) stay inside the two-file scope plus the single
src/gui/README.md accuracy line; no violations added. Complexity Tracking stays empty.

## Project Structure

### Documentation (this feature)

```text
specs/011-rewrite-readme/
├── plan.md                    # This file
├── research.md                # Phase 0 output: fact base, content disposition, wording decisions
├── data-model.md              # Phase 1 output: document/section/statement/providers-table entities
├── quickstart.md              # Phase 1 output: validation guide
├── contracts/
│   └── readme-structure.md    # Phase 1 output: canonical section contract for both language files
├── checklists/
│   └── requirements.md        # spec quality checklist (from /speckit.specify)
└── tasks.md                   # Phase 2 output (/speckit.tasks — NOT created here)
```

### Source Code (repository root)

```text
README.md                      # CHANGED: full rewrite — plain-language user guide
README.ru.md                   # CHANGED: mirror rewrite in Russian (same structure, same facts)
src/gui/README.md              # CHANGED: line 3 only — "OpenCode Desktop 2.6.3" → "2.6.4" (FR-006)
package.json                   # UNCHANGED: no version bump, no dependency change (FR-011)
src/**                         # UNCHANGED: all runtime code
tests/**                       # UNCHANGED: all suites
specs/** (historical)          # UNCHANGED: dated records keep their statements
AGENTS.md                      # UNCHANGED: carries no host-platform claim (verified by grep)
```

**Structure Decision**: documentation-only change; no new modules, no scripts, no
tooling. Both language files implement one shared section contract
([contracts/readme-structure.md](./contracts/readme-structure.md)) — the contract is the
single source for the outline, the frozen statement text, the pinned-release mapping,
and the forbidden-content list, so the two files cannot drift. Maintainer content is not
recreated anywhere: it already has canonical homes (module READMEs, AGENTS.md, specs).

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
