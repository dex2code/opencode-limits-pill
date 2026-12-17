# Implementation Plan: Codebase Review and Hardening

**Branch**: `008-codebase-review-hardening` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/008-codebase-review-hardening/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

A behavior-preserving full-codebase review that produces a dispositioned findings register (100% module coverage), then fixes confirmed defects and tech debt, hardens verified reliability gaps, and applies only measured optimizations (≥10% reproducible relative improvement per the clarified threshold) — all without changing any documented behavior: pill/dialog states, failure messages and codes, validation outcomes, cadence defaults, and the 10 s retrieval timeout stay frozen. Zero static-analysis warnings with no suppressions; no new runtime dependencies; documentation updated in the same change as code.

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict); Node.js >= 22.12; Bun 1.4.5 for tooling and script execution.

**Primary Dependencies**: runtime: `@opencode/plugin` 2.6.0; dev: `typescript`, `@biomejs/biome` 2.6.11, `vitest` 5.1.2, `dependency-cruiser` 18.9.1, `effect` 4.1.0 (unused in code — removal candidate, see research R7).

**Storage**: N/A — the plugin persists nothing (documented); user configuration lives in opencode.json(c) options read at window start.

**Testing**: Vitest 5.1.2 — 481 automated checks across 43 suites (contract suite + unit for core/server/providers/gui); deterministic doubles only; baseline all green.

**Target Platform**: OpenCode Desktop 2.6.0 (Psychoscript GUI contract 1.21 via emitted `dist/gui` window half).

**Project Type**: Desktop plugin npm package (server half + emitted plain-CommonJS window half), published as `opencode-limits-pill`.

**Performance Goals**: documented budgets preserved: default refresh cadence 180 s (accepted 30–3600), hard 10 s retrieval timeout. Optimization targets measured per metric (verification runtime, package size, startup work) with the ≥10% adoption threshold.

**Constraints**: behavior-preserving (frozen contracts, see [contracts/frozen-contracts.md](contracts/frozen-contracts.md)); zero warnings with suppressions forbidden (clarified Q1); no new runtime dependencies; secrets confined to the retrieval path; dependency rules enforced by `.dependency-cruiser.cjs`.

**Scale/Scope**: 52 modules, ~4.3k src lines, ~8.4k test lines; 4 provider instances (deepseek, zai-coding-plan, moonshotai, moonshotai-cn); one findings register covering 100% of source modules.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Principle / Standard | How this plan satisfies it | Status |
|------|----------------------|----------------------------|--------|
| G1 | I. SOLID Design | Behavior-preserving scope: fixes and refactorings keep every unit's single reason to change; no new behavior mixes into unrelated modules. FR-003/FR-010 forbid contract drift. | PASS |
| G2 | II. Modular Architecture | `bun run depcruise` must stay green after every change; no new cross-module imports; `core` stays framework-free; `gui` never imports `server`/`providers`. Register module table maps 1:1 to real modules. | PASS |
| G3 | III. Extensibility and Reuse | Adapter duplication is deduped only where semantics are identical for all consumers (research R5); platform isolation (moonshot global/China) may justify duplication. No speculative generalization; shared abstractions introduced only with a second real consumer. | PASS |
| G4 | IV. Self-Documenting Code | FR-006: docs updated in the same change; the single `any` in the host contract declaration is eliminated in code (research R1), not suppressed (Q1: literal zero). | PASS |
| G5 | V. Simplicity and Readability | FR-007/SC-005: an optimization below the 10% threshold is rejected, not kept; no new abstraction layers for optimization's sake. | PASS |
| G6 | Architecture Standards | No new runtime dependencies (FR-009); configuration/side-effect composition untouched; dependency graph auto-checked (existing gate); typecheck+lint pass before merge. | PASS |
| G7 | Workflow & Quality Gates | Spec exists; this plan maps decisions to Principles I–V; FR-004 requires regression coverage per fix; merge blocked on any unresolved MUST violation or failing gate. | PASS |

**Post-Design Re-Evaluation (after Phase 1)**: design artifacts introduce no code, no dependencies, and no module changes; the frozen-contracts inventory strengthens G2/G3 enforcement during review. All gates remain PASS; Complexity Tracking stays empty.

## Project Structure

### Documentation (this feature)

```text
specs/008-codebase-review-hardening/
├── plan.md                    # This file (/speckit.plan command output)
├── research.md                # Phase 0 output (/speckit.plan command)
├── data-model.md              # Phase 1 output (/speckit.plan command)
├── contracts/
│   └── frozen-contracts.md    # Phase 1 output: inventory of contracts the review must not change
├── quickstart.md              # Phase 1 output: validation/run guide
├── findings.md                # The findings register (created and maintained in the tasks phase)
└── tasks.md                   # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── core/                      # framework-free: errors, provider-adapter, provider-registry,
│                              #   provider-status, settings, subscription-controller, subscription-state
├── rpc.ts                     # shared typed StatusRpc contract
├── providers/
│   ├── deepseek/              # adapter, balance, client, constants, errors, format, ports, index
│   ├── moonshot/              # adapter, balance, client, constants, errors, format, ports, round, index
│   ├── zai-coding-plan/       # adapter, client, constants, errors, format, ports, usage, index
│   └── index.ts               # production catalog registration
├── server/                    # credentials, index, plugin, status-service
└── gui/                       # contract.d.ts, dialog, i18n/en, ids, init, pill, ports, scheduler,
                               #   status-client, target, manifest/plugin.toml (emitted to dist/gui)
scripts/
├── build-fixture.ts
├── build-gui.ts
└── check-package.ts           # package contents guard (pack:check)

tests/
├── contract/                  # shared adapter contract suite + per-provider coverage
├── unit/
│   ├── core/
│   ├── gui/
│   └── providers/
├── helpers/                   # deterministic fakes, provider response builders
└── fixtures/                  # test-only fixture adapter (never published)
```

**Structure Decision**: no new source directories — the feature changes existing modules only. The one new artifact is the findings register at `specs/008-codebase-review-hardening/findings.md` (spec FR-001/FR-002), kept out of the published tarball by the existing `pack:check` guard, which already rejects `specs/`.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No violations: all gates PASS (see table above); no tracking entries.
