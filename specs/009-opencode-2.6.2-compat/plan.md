# Implementation Plan: Update to the Latest OpenCode Plugin Release (2.6.3)

**Branch**: `009-opencode-2.6.2-compat` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-opencode-2.6.2-compat/spec.md`

## Summary

Move the host-contract dependency `@opencode/plugin` 2.6.0 → **2.6.3** and re-target the
supported-platform statement to **OpenCode Desktop 2.6.3 only** (spec Clarifications
2026-12-17; retargeted 2.6.2 → 2.6.3 on 2026-12-18 by the T001 guard, §R8). Research
([research.md](./research.md) §R1) established from the npm tarball
diff that the package payload — every `dist/**` type and runtime file and the whole
`gui-experimental/**` Psychoscript contract 1.21 — is **byte-identical** across
2.6.0–2.6.3; only version metadata and the pinned sibling `@opencode/*` versions
moved (`effect` stays 4.1.0). The release is therefore expected to be a **metadata +
verification** change:

- Bump the exact pin in `package.json`, regenerate `bun.lock`, re-run every verification
  gate (FR-002, FR-010). The only plausible drift channel is type re-exports from the
  bumped siblings (`@opencode/schema`, `@opencode/client`) flowing through `Rpc`,
  `Plugin`, and `PluginOptions` (§R2); any drift is FR-003 adaptation work, closed by the
  dual-config typecheck.
- No source changes are planned: all four modules (`core`, `providers`, `server`, `gui`)
  and `rpc.ts` stay untouched unless a gate fails (§R3: the host provides the plugin
  library at runtime, so the Desktop 2.6.3 smoke, not the lockfile, is the runtime gate).
- Update the supported-platform statement in `README.md`, `README.ru.md`, and
  `src/gui/README.md` to name exactly 2.6.3 with the pinned fallback matrix
  (0.6.0 for Desktop 2.6.0–2.6.2, 0.5.x for 2.5.1) — FR-009, SC-005 (§R7).
- The package bumps 0.6.0 → **0.7.0**: a new published line whose statement names a new
  host target, keeping 0.6.0 intact as the pinned fallback for older 2.6.x hosts (§R5).

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict, dual `tsconfig.json` + `tsconfig.gui.json`);
Node.js >= 22.12; Bun 1.4.5. No language-level changes.

**Primary Dependencies**: `@opencode/plugin` **2.6.3** (exact pin, from 2.6.0). Transitive
`effect` stays 4.1.0 (direct dependency of the host package, unchanged across 2.6.0–2.6.3,
verified in its `package.json` diff). All devDependencies unchanged (`typescript`,
`@biomejs/biome`, `vitest`, `dependency-cruiser`, `@types/node`).

**Storage**: none of the plugin's own (unchanged): user configuration lives in
opencode.json(c) (`refreshIntervalSeconds`); provider credentials stay in the host.

**Testing**: existing Vitest suites (`tests/unit`, `tests/contract`) unchanged; Biome,
dependency-cruiser, dual `tsc --noEmit`; `bun run pack:check` (exports map + tarball
invariants); `bun run lifecycle:check` against `opencode2` 2.6.3; manual Desktop 2.6.3
smoke per [quickstart.md](./quickstart.md). Zero skipped or disabled checks (FR-010).

**Target Platform**: OpenCode Desktop **2.6.3** (Psychoscript GUI contract 1.21) on macOS,
Linux, Windows; manual checks on macOS. Desktop 2.6.0–2.6.2 are served by the pinned 0.6.0
line; Desktop 2.5.1 by the 0.5.x line (spec Clarifications 2026-12-17/2026-12-18).

**Project Type**: single npm package; OpenCode Desktop plugin with two halves (Promise
server plugin + Psychoscript GUI plugin), unchanged.

**Performance Goals**: parity with the 0.6.0 release (SC-004): pill visible ≤ 5 s after
selecting a supported model; refresh cadence unchanged (immediate + configured interval,
default 180 s, single-flight).

**Constraints**: zero new runtime dependencies; no source changes unless a gate reveals
contract drift (FR-003/FR-004 — deprecated host interfaces must not be newly relied on);
docs updated in the same change as the pin (FR-009); the statement names exactly one
supported host release (FR-009, Clarifications).

**Scale/Scope**: single-user desktop plugin, built-in provider catalog untouched, one
window half, one server half. Scope is one version bump + lockfile + three docs files
(+ release-notes entry), plus verification.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Verdict | Evidence |
|---|-----------|---------|----------|
| 1 | I. SOLID Design | PASS | No design change: each module keeps its single reason to change; the bump touches dependency metadata only, and consumers (`server`, `gui`) keep depending on the same narrow host contracts (`Plugin`, `PluginOptions`, `Rpc`, GUI ambient types). |
| 2 | II. Modular Architecture | PASS | Module boundaries, dependency direction, and `depcruise` rules are untouched; external host access still goes exclusively through the existing adapters and the pinned host package. |
| 3 | III. Extensibility and Reuse | PASS | Public contracts are unchanged (exports map, `StatusRpc`, manifest contract 1.21). The host-compatibility contract is versioned with an explicit migration path: 0.7.0 for Desktop 2.6.3, 0.6.0 pinned for Desktop 2.6.0–2.6.2, 0.5.x for 2.5.1 ([contracts/platform-compat.md](./contracts/platform-compat.md)). |
| 4 | IV. Self-Documenting Code | PASS | Documentation is updated in the same change as the pin it describes: `README.md`, `README.ru.md`, `src/gui/README.md` + release notes (FR-009); no stale supported-platform text may survive (tasks verify by grep). |
| 5 | V. Simplicity and Readability | PASS | The simplest change that satisfies the spec: a pin bump, lockfile regeneration, docs edit, and verification. No new abstractions, no speculative compatibility shims for unclaimed host versions (YAGNI). |

**Gates**: PASS — no violations to justify. Re-checked after Phase 1 design: the contract
artifact ([contracts/platform-compat.md](./contracts/platform-compat.md)) documents the
versioned host-compatibility contract and migration path; no violations added.

## Project Structure

### Documentation (this feature)

```text
specs/009-opencode-2.6.2-compat/
├── plan.md                  # This file
├── research.md              # Phase 0 output: upstream-change analysis, all resolved
├── data-model.md            # Phase 1 output: compatibility record, dependency pin
├── quickstart.md            # Phase 1 output: Desktop 2.6.3 validation guide
├── contracts/               # Phase 1 output
│   └── platform-compat.md   # host-compatibility + package manifest contract
├── checklists/
│   └── requirements.md      # spec quality checklist (from /speckit.specify)
└── tasks.md                 # Phase 2 output (/speckit.tasks — NOT created here)
```

### Source Code (repository root)

```text
package.json               # CHANGED: dependencies["@opencode/plugin"] 2.6.0 -> 2.6.3
                           #   (exact pin), version 0.6.0 -> 0.7.0
bun.lock                   # REGENERATED (bun install)
README.md                  # CHANGED: supported-platform statement -> Desktop 2.6.3 only
                           #   + fallback matrix; release notes entry for 0.7.0
README.ru.md               # CHANGED: same statement in Russian
src/
├── gui/README.md          # CHANGED: supported platform line
├── gui/                   # UNCHANGED (Psychoscript window half; ambient contract 1.21
│                          #   types from @opencode/plugin/gui-experimental — identical)
├── core/                  # UNCHANGED: contracts, state machine, controller, settings
├── rpc.ts                 # UNCHANGED: typed StatusRpc (re-export types re-verified by tsc)
├── providers/             # UNCHANGED: built-in catalog + DeepSeek / Z.AI / Moonshot
└── server/                # UNCHANGED: plugin setup, registry, status service,
                           #   credential resolver, RPC host
tests/                     # UNCHANGED (all suites must stay green — FR-010)
scripts/                   # UNCHANGED (verify/pack:check/lifecycle:check as-is)
```

**Structure Decision**: existing single-package layout is kept with no new modules. The
change surface is dependency metadata, the lockfile, and the supported-platform
documentation; `src/**` and `tests/**` are expected to be untouched, and any required
edit there is treated as contract drift to be fixed under FR-003, not as new design.
