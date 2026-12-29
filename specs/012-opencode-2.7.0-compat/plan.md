# Implementation Plan: Upgrade to the Latest OpenCode Host Contract and Release It (2.7.0)

**Branch**: `012-opencode-2.7.0-compat` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/012-opencode-2.7.0-compat/spec.md`

## Summary

Move the host-contract dependency `@opencode/plugin` 2.6.4 → **2.7.0** (npm `latest`,
published 2026-12-29, lockstep with OpenCode Desktop v2.7.0), re-target the
supported-platform statement to **OpenCode Desktop 2.7.0 only**, and — new versus the
previous compat release — deliver the release itself: full verification gates, one release
commit, a push of `main` to GitHub (which also publishes the completed-but-unpushed
`limits-fresh-session-error` fix), and an npm publication of the new line **0.9.0**
(research §R5). Research ([research.md](./research.md) §R1) established from the npm
tarball diff that 2.6.4 → 2.7.0 is **additive-only** for every surface the plugin
consumes:

- The Psychoscript GUI contract moves 1.22 → **1.23** with additive-only deltas (Audio
  `rate`/`Position()`/`Seek()`/`SetRate()`, Video `SetRate()`, one `Composer.IsEmpty()`
  docstring refinement; zero removals or signature changes). Our manifest stays
  `contract = "1.21"` (§R4): the declared contract is the *minimum* the window half
  needs, and the 0.8.x line already proved a 1.21 manifest on a newer vendor contract.
- Server-side deltas (`dist/host.d.ts` docstring, `dist/promise/adapter.d.ts` import
  style, symlink-aware `dist/source.*` machinery) touch nothing the plugin imports
  (§R2); `effect` stays 4.1.0 and the exports map is unchanged.
- The release is therefore expected to be a **metadata + docs + release-mechanics**
  change with zero `src/**` edits: pin bump, `bun.lock` regeneration, statement update in
  `README.md` / `README.ru.md` / `src/gui/README.md` + manifest version, gates, Desktop
  2.7.0 smoke, commit, push, `npm publish` (§R8). Any gate failure is FR-003 adaptation
  work, scoped by the failing gate.

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict, dual `tsconfig.json` + `tsconfig.gui.json`,
both `skipLibCheck: true`); Node.js >= 22.12; Bun 1.4.5. No language-level changes.

**Primary Dependencies**: `@opencode/plugin` **2.7.0** (exact pin, from 2.6.4). Transitive
`effect` stays 4.1.0 (verified in the host package's `package.json` diff, §R1); the
sibling pins (`@opencode/ai`, `@opencode/client`, `@opencode/protocol`, `@opencode/schema`,
`@opencode/util`, peer `@opencode/theme`) move 2.6.4 → 2.7.0 in lockstep inside the host
package. All devDependencies unchanged.

**Storage**: none of the plugin's own (unchanged): user configuration lives in
opencode.json(c) (`refreshIntervalSeconds`); provider credentials stay in the host.

**Testing**: existing Vitest suites unchanged; Biome, dependency-cruiser, dual
`tsc --noEmit`; `bun run pack:check` (exports map + tarball invariants);
`bun run lifecycle:check` against the updated **opencode2 2.7.0**; manual Desktop 2.7.0
smoke per [quickstart.md](./quickstart.md). Zero skipped or disabled checks (FR-009).
Release-mechanics verification: `git push` outcome, `npm view opencode-limits-pill
dist-tags` (research §R8).

**Target Platform**: OpenCode Desktop **2.7.0** (Psychoscript GUI vendor contract 1.23,
declared manifest contract 1.21) on macOS, Linux, Windows; manual checks on macOS. The
local machine currently runs Desktop 2.6.6 — the app must be updated to 2.7.0 before the
smoke (§R8). Older Desktops are served by pinned lines: 2.6.4–2.6.7 → published 0.8.1,
2.6.3 → 0.7.0, 2.6.0–2.6.2 → 0.6.0, 2.5.1 → 0.5.x.

**Project Type**: single npm package; OpenCode Desktop plugin with two halves (Promise
server plugin + Psychoscript GUI plugin), unchanged.

**Performance Goals**: parity with the 0.8.1 release (SC-004): pill visible ≤ 5 s after
selecting a supported model; refresh cadence unchanged (immediate + configured interval,
default 180 s, single-flight).

**Constraints**: zero new runtime dependencies; no source changes unless a gate reveals
contract drift (FR-003/FR-004); docs updated in the same change as the pin (FR-012,
including removing the stale "current release (0.8.0)" wording); the statement names
exactly one supported host release; the published artifact must be traceable to the
pushed release commit (FR-010/FR-011, SC-006); unrelated uncommitted files (bug-workflow
infrastructure) must stay out of the release commit (spec Edge Case 6).

**Scale/Scope**: single-user desktop plugin, built-in provider catalog untouched, one
window half, one server half. Scope: one version bump + lockfile + three docs files +
manifest version, plus verification and the release sequence (commit → push → publish).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Verdict | Evidence |
|---|-----------|---------|----------|
| 1 | I. SOLID Design | PASS | No design change: each module keeps its single reason to change; the bump touches dependency metadata, docs, and release mechanics only, and consumers (`server`, `gui`) keep depending on the same narrow host contracts (`Plugin`, `PluginOptions`, `Rpc`, GUI ambient types). |
| 2 | II. Modular Architecture | PASS | Module boundaries, dependency direction, and `depcruise` rules are untouched; external host access still goes exclusively through the existing adapters and the pinned host package. |
| 3 | III. Extensibility and Reuse | PASS | Public contracts are unchanged (exports map, `StatusRpc`, manifest contract 1.21). The host-compatibility contract is versioned with an explicit migration path: 0.9.0 for Desktop 2.7.0, pinned older lines per [contracts/platform-compat.md](./contracts/platform-compat.md). The release record makes every published artifact traceable to its verified source (FR-010/FR-011). |
| 4 | IV. Self-Documenting Code | PASS | Documentation is updated in the same change as the pin it describes: `README.md`, `README.ru.md`, `src/gui/README.md`, manifest version (FR-012); no stale version claim — including the existing "current release (0.8.0)" leftover — may survive (tasks verify by grep). |
| 5 | V. Simplicity and Readability | PASS | The simplest change that satisfies the spec: a pin bump, lockfile regeneration, docs edit, and verification, followed by the project's standard publish flow. No new abstractions, no compatibility shims for unclaimed host versions (YAGNI). |

**Gates**: PASS — no violations to justify. Re-checked after Phase 1 design: the contract
artifact ([contracts/platform-compat.md](./contracts/platform-compat.md)) documents the
versioned host-compatibility contract, the migration path, and the release-traceability
rules; no violations added.

## Project Structure

### Documentation (this feature)

```text
specs/012-opencode-2.7.0-compat/
├── plan.md                  # This file
├── research.md              # Phase 0 output: upstream-change analysis + release mechanics, all resolved
├── data-model.md            # Phase 1 output: compatibility record, dependency pin, release record
├── quickstart.md            # Phase 1 output: Desktop 2.7.0 validation + release guide
├── contracts/               # Phase 1 output
│   └── platform-compat.md   # host-compatibility + package manifest + release-traceability contract
├── checklists/
│   └── requirements.md      # spec quality checklist (from /speckit.specify)
└── tasks.md                 # Phase 2 output (/speckit.tasks — NOT created here)
```

### Source Code (repository root)

```text
package.json               # CHANGED: dependencies["@opencode/plugin"] "2.6.4" -> "2.7.0"
                           #   (exact pin), version 0.8.1 -> 0.9.0
bun.lock                   # REGENERATED (bun install)
README.md                  # CHANGED: supported-platform statement -> Desktop 2.7.0 only
                           #   + fallback matrix (adds Desktop 2.6.4–2.6.7 -> 0.8.1);
                           #   removes stale "current release (0.8.0)" wording
README.ru.md               # CHANGED: same statement in Russian
src/
├── gui/README.md          # CHANGED: supported platform line ("Desktop 2.6.4" -> 2.7.0)
├── gui/manifest/plugin.toml  # CHANGED: version 0.8.1 -> 0.9.0 (pack:check enforces ==
                           #   package version); contract stays "1.21" (research §R4)
├── gui/                   # UNCHANGED (Psychoscript window half; hand-curated ambient
│                          #   surface in contract.d.ts — vendor deltas are additive-only)
├── core/                  # UNCHANGED: contracts, state machine, controller, settings
├── rpc.ts                 # UNCHANGED: typed StatusRpc (re-export types re-verified by tsc)
├── providers/             # UNCHANGED: built-in catalog + DeepSeek / Z.AI / Moonshot
└── server/                # UNCHANGED: plugin setup, registry, status service,
                           #   credential resolver, RPC host
tests/                     # UNCHANGED (all suites must stay green — FR-009)
scripts/                   # UNCHANGED (verify/pack:check/lifecycle:check as-is)
.specify/, .opencode/      # NOT part of the release commit: uncommitted bug-workflow
                           #   infrastructure stays uncommitted (spec Edge Case 6)
```

**Structure Decision**: existing single-package layout is kept with no new modules. The
change surface is dependency metadata, the lockfile, the supported-platform documentation,
and the manifest version; `src/**` and `tests/**` are expected to be untouched, and any
required edit there is treated as contract drift to be fixed under FR-003, not as new
design. The release sequence (commit → push → `npm publish` → registry verification) uses
the repository's existing tooling only; no release scripts are added.
