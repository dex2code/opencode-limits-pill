# Research: Rewrite README for Users

**Feature**: 011-rewrite-readme | **Date**: 2026-12-18 | **Spec**: [spec.md](./spec.md)

All decisions resolved; no NEEDS CLARIFICATION items remain. Fact-checks were run live
against the public npm registry on 2026-12-18.

## R1 — Fact base for the supported-platform statement

**Decision**: The statement targets exactly one current host release: **OpenCode Desktop
2.6.4** via `@opencode/plugin@2.6.4`, matching the published manifest of release 0.8.0
(npm `latest`). Older host releases map to the pinned plugin line that serves them:
Desktop 2.6.3 → **0.7.0**, Desktop 2.6.0–2.6.2 → **0.6.0**, Desktop 2.5.1 → the **0.5.x**
line (published as 0.5.0).

**Evidence** (run 2026-12-18):

```text
$ npm view opencode-limits-pill version dependencies dist-tags
version = '0.8.0'
dependencies = { '@opencode/plugin': '2.6.4' }
dist-tags = { latest: '0.8.0' }

$ npm view opencode-limits-pill versions --json
["0.0.0-stage","0.1.0","0.2.0","0.3.0","0.4.0","0.5.0","0.6.0","0.7.0","0.8.0"]

$ npm view opencode-limits-pill@0.7.0 dependencies
{ '@opencode/plugin': '2.6.3' }

$ npm view opencode-limits-pill@0.6.0 dependencies
{ '@opencode/plugin': '2.6.0' }
```

Cross-check: specs/010 tasks T033 records the user's decision to keep the 2.6.4 pin and
explicitly defers this statement update to a dedicated change (this feature).

**Rationale**: the statement must describe the release a user actually installs from
npm, not the repository's working state at some earlier moment. The one-host-plus-mapping
shape is the established pattern (spec 009 clarifications: name exactly one verified host
release; direct every other host release to the pinned plugin release serving it).

**Alternatives considered**:
- Keep 2.6.3 as the named platform — rejected: contradicts the published 0.8.0 manifest.
- Name several supported hosts (2.6.3 + 2.6.4) — rejected: breaks the one-verified-host
  pattern; no verification record for a multi-host claim exists.
- Omit the mapping — rejected: strands users of older Desktop releases with no guidance.

## R2 — Content disposition of the current README

**Decision**: full inventory of the current ~505-line README.md (README.ru.md mirrors it)
→ keep / drop / move. "Move" targets already exist; nothing is recreated.

| Current block | Disposition | Canonical home if dropped |
|---|---|---|
| Title + language switcher | **Keep** (condensed) | — |
| Intro paragraph | **Keep**, condensed to 2–3 plain sentences; drop the fixture-adapter sentence and the "core, server, RPC, GUI are provider-agnostic" sentence | — |
| Supported providers table (5 columns) | **Replace** with short per-provider blocks (clarification Q1) | — |
| Per-provider deep sections: pill/details render examples, strict validation rules, credentials chains, request details, failure tables with codes, references | **Drop** from README | specs/002, specs/003, specs/004 (canonical), src/providers/README.md |
| Features → Pill states table | **Keep**, condensed to a user-language list (5 states + short visual hints) | — |
| Features → Details dialog behavior (focus, in-place updates, Refresh control) | **Reduce** to the user-visible essentials inside the states list / failure section; internal mechanics (focus restore, teardown) drop | specs/001, specs/006 |
| Features → Refresh scheduling (single-flight, injected Clock/Scheduler) | **Drop** internals; keep user-visible facts: immediate first retrieval, default 180 s cadence, stale keeps last text | specs/001, specs/006 |
| Configuration (`refreshIntervalSeconds`) | **Keep**: option name, default 180 s, range 30–3600, jsonc example, "applies from next app start" | — |
| Configuration → 0.5.x host-store migration note | **Drop** (historical, one-time cohort note) | specs/007 |
| Install, update, remove | **Keep**: three commands + npm link + corrected statement + mapping with versioned pin commands (clarification Q3) | — |
| Architecture (dirs, exports, depcruise rules) | **Drop** | src/*/README.md, AGENTS.md |
| Local testing (repo install, fixture adapter) | **Drop** | specs/001–004 quickstarts, tests/fixtures |
| Development (requirements, scripts, test layout, pack guard) | **Drop**; keep a 2–3-line pointer section with links | src/*/README.md, AGENTS.md |
| Verification state log (010/008/009/007 entries) | **Drop** (specs are the record) | specs/* |
| License: MIT | **Keep** one line | — |

**Rationale**: FR-004 defines the keep-list, FR-005 the drop-list; the clarification Q1
fixes the per-provider depth. Every dropped block already has a canonical, current home —
verified by grep: among src docs only `src/gui/README.md` carries a host-version claim
(§R8); AGENTS.md carries none.

**Alternatives considered**:
- Keep the references/API-doc links in the README — rejected: maintainer-oriented, the
  specs keep them.
- Keep the 0.5.x migration note — rejected: addresses a shrinking legacy cohort; the
  statement already directs 2.5.1 users to 0.5.x, where the note's facts live in specs.

## R3 — New outline

**Decision**: 9 sections, both files, in this order (titles per language in
[contracts/readme-structure.md](./contracts/readme-structure.md)):

1. Title + language switcher
2. What it is (2–3 sentences)
3. Supported providers (4 short blocks + the "hidden for anything else, zero requests" line)
4. Install, update, remove (commands + statement + pinned mapping)
5. Configure the refresh interval (option, default, range, example, next-start rule)
6. What the pill shows (5 states in user language)
7. If something fails (failed pill, dialog message, safety guarantee)
8. Development (pointer links only)
9. License

**Rationale**: mirrors FR-004's content list in reading order; expected size ~80–110
lines, comfortably inside the ≤200 target (§R5).

**Alternatives considered**: a summary table instead of per-provider blocks — rejected
(clarification Q1 chose blocks); more sections — rejected as scope creep.

## R4 — Statement wording

**Decision**: follow the 009 pattern — one named host release, then pinned mapping with
commands. Canonical wording frozen in
[contracts/readme-structure.md](./contracts/readme-structure.md) (English and Russian).

**Rationale**: reuses verified, reviewed language; the mapping-with-commands upgrade
comes from clarification Q3. The pin-based claim (Desktop 2.6.4 from the manifest pin) is
accepted per the recorded maintainer decision (specs/010 T033).

**Alternatives considered**: a version table without commands — rejected (Q3 chose
ready-to-run commands); prose-only guidance — rejected as less testable.

## R5 — Volume policy

**Decision**: binding metric: both files shrink by **more than 60%** (README.md ~505 →
≤202 lines); target: **≤200 lines** (README.ru.md mirrors, from ~461). Measured with
`wc -l`. Exceeding 200 lines is acceptable only when FR-004's required content cannot
fit (clarification Q2).

**Rationale**: keeps the acceptance test objective while allowing content completeness
to win over an arbitrary ceiling.

**Alternatives considered**: hard MUST ≤200 — rejected by clarification Q2; percentage-only
metric — rejected: a numeric anchor keeps the intent concrete.

## R6 — Mirror policy for README.ru.md

**Decision**: README.ru.md implements the same section contract: identical section
structure and facts, faithful plain-Russian translation. Canonical terminology: «пилюля»,
«диалог с деталями», «провайдер». Fixed English user-facing strings (pill text like
`5h usage: 4%`, `Insufficient balance`, `Failed to get data!`, dialog messages) stay
verbatim in both languages — they are product strings, not documentation prose.

**Rationale**: FR-007; the current pair already follows this convention.

**Alternatives considered**: retranslating product strings — rejected: would contradict
what users actually see on screen.

## R7 — Dropped-facts audit (nothing invented, nothing user-critical lost)

**Decision**: claims not carried into the rewrite are inventoried in §R2 with homes.
Claims that cannot be confirmed from a current source are dropped rather than reworded
(FR-008). Audit found no user-critical fact that exists only in the README: the
maintainer-only facts (validation matrices, credential chains, request/endpoint details,
failure codes, Z.AI live-validation status) are canonical in specs 002/003/004 and the
008 frozen contracts; the user-relevant facts (display formats in user terms, defaults,
ranges, commands) all restate spec/code-verified values.

**Rationale**: FR-008 traceability; Edge Cases in the spec.

**Alternatives considered**: carrying over unverifiable prose "to be safe" — rejected:
untraceable claims are exactly the defect this feature fixes.

## R8 — src/gui/README.md accuracy fix

**Decision**: line 3 changes only: "The desktop interface half for OpenCode Desktop
2.6.3" → "…for OpenCode Desktop 2.6.4". No other edit to that file.

**Rationale**: FR-006 — the document carries a host-platform claim and must not become
stale when the statement moves to 2.6.4 (Constitution IV). Grep verified this is the
only such claim outside the two READMEs and historical specs.

**Alternatives considered**: leaving it — rejected: creates a contradictory platform
claim in the same change; rewriting that file — rejected: out of scope (FR-011).

## R9 — npm page and versioning consequences

**Decision**: no package version bump and no npm metadata change (FR-011 keeps
package.json untouched). Consequence recorded: npm serves the README from the published
package tarball, so the npmjs.com package page continues to show the old README until
the maintainer publishes the next release.

**Correction applied**: the spec's edge case originally claimed npm "serves the
repository's README … updates the npm package page automatically" — factually wrong
(npm does not read from the repository). The edge case was corrected in spec.md on
2026-12-18 to state the tarball behavior; this research entry records the change.

**Rationale**: keeping the docs change unpublishable-as-docs is acceptable: the statement
on the npm page matches the published 0.8.0 release (its own manifest pins 2.6.4, but the
published tarball carries the old README text). Whether to publish a docs-release is the
maintainer's separate call, out of scope here.

**Alternatives considered**: bumping to 0.8.1 to ship the README to npm — rejected:
unrequested scope (FR-011); noted for the maintainer instead.

**Postscript (2026-12-18, after implementation)**: the maintainer requested publication
of the rewritten READMEs ("коммитим и выкладываем везде"), so the rejected alternative
above was taken up as a separate explicit decision: version bumped 0.8.0 → **0.8.1**
(docs-only → PATCH), committed, pushed, and published to npm. This publication decision
is outside the feature's file scope by the maintainer's call.
