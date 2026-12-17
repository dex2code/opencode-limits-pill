# Research: Codebase Review and Hardening

**Branch**: `008-codebase-review-hardening` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

All NEEDS CLARIFICATION items resolved; the technical context is fully known from the repository. Decisions below are grounded in code observations made 2026-12-17.

## R1 — Eliminating the single static-analysis warning in code (no suppression)

**Decision**: Change the `CreateSignal` generic default in `src/gui/contract.d.ts:292` from `any[]` to `[]`, aligning it with the file's own existing convention — `Signal<T extends unknown[] = []>` (line 202) and `ScriptSignal<T extends unknown[] = []>` (line 209) already default to the empty tuple.

**Rationale**: The clarified policy (Q1) is a literal zero warnings with suppressions forbidden. The fix is types-only and runtime-neutral (declaration file; the emitted CommonJS window half is unaffected). The sole call site, `src/gui/init.ts:61` (`const redrawSignal = ctx.CreateSignal()`), passes no payload and calls only `redrawSignal.Fire()` (line 75); with `T = []`, `Fire(...args: [])` accepts the zero-argument call, so nothing else changes. The current `any[]` default is also inconsistent with the same file's own `[]` defaults, so the change improves contract consistency rather than diverging from the host API's shape.

**Alternatives considered**:
- `unknown[]` default — also removes the warning and is equally safe here, but `[]` matches the neighboring declarations exactly; chosen for internal consistency.
- `biome-ignore` suppression with rationale — rejected: forbidden by the clarified Q1 policy.
- Leaving the warning and weakening FR-005 — rejected: contradicts the spec.

**Residual verification (tasks phase)**: after the edit, `bun run typecheck` and `bun run lint` must both pass with zero warnings; `tests/unit/gui/controller-runtime.test.ts` must stay green.

## R2 — Findings register: location and format

**Decision**: The register lives at `specs/008-codebase-review-hardening/findings.md`, created and maintained during the tasks phase. Two sections: (1) **Module Verdicts** — one row per enumerated module (module path → verdict: `clean` or list of finding IDs); (2) **Findings** — one row per finding (ID `F-###` → location → category → severity → description → evidence → disposition).

**Rationale**: FR-001/FR-002 require a complete, dispositioned register; feature artifacts conventionally live in the feature directory (specs/001–007 precedent), and the existing `pack:check` guard already rejects `specs/` from the tarball, so the register cannot leak into the published package. Markdown tables keep it reviewable in-repo without tooling.

**Alternatives considered**:
- `docs/` top-level directory — rejected: introduces a new repo convention for a single-feature artifact; feature dir keeps related artifacts together.
- Issue-tracker entries — rejected: the register must be complete and verifiable in-repo (SC-001/SC-002), not scattered across an external system.
- Machine-readable (JSON/YAML) — rejected: YAGNI for one feature's working record; markdown is the project's artifact language.

## R3 — Severity scale for findings

**Decision**: Three levels — `major` (defect or reliability gap with correctness, trust, or user-visible impact, including any secret-leak potential), `minor` (tech debt with concrete maintenance cost: duplication, dead code, stale docs, type looseness), `note` (observation recorded for context; no action required).

**Rationale**: FR-002 requires a recorded severity but not a scale; three levels are enough to order the work without bureaucracy, and the boundaries map directly to the four finding categories (defect/reliability → major by default; debt → minor by default; context → note).

**Alternatives considered**:
- Five-level scale (blocker…trivial) — rejected: speculative granularity for a one-maintainer codebase (constitution V).
- No scale, only category — rejected: FR-002 mandates severity; dropping it would violate the spec.

## R4 — Optimization candidates and measurement methodology

**Decision**: Completeness-based (Q3): every candidate the review identifies is measured and recorded; adoption requires ≥10% relative improvement reproducible on re-run (Q2). Initial candidate list from spec-time observation (each must be measured, none pre-adopted):

- **C1 — test isolation strategy**: Vitest's own output (2026-12-17 baseline run) reports ~407 ms of the 823 ms test phase attributable to 43 spawned workers and suggests `isolate: false`. Metric: test-phase runtime. Risk to verify: cross-file state contamination must be excluded by keeping the full suite green unchanged.
- **C2 — shipped package size**: measure `npm pack` tarball bytes before/after; `scripts/check-package.ts` defines required contents, so removals must not break the guard. If <10% is removable, record rejection with the measurement.
- **C3 — per-gate verification runtime**: measure each gate (`typecheck`, `lint`, `depcruise`, `test`, `build`) separately; adopt only a change that keeps every gate's strictness while gaining ≥10% on its measured metric.
- **C4 — duplicate status client construction**: `src/gui/init.ts` builds `createRpcStatusClient(gateway)` twice (line 66 inside the runtime wiring and line 150 in the catalog bootstrap). Verify whether the second instance is redundant; if so, record as a finding (debt/optimization candidate) and fix only if the change is behavior-neutral.

**Rationale**: SC-005 demands every identified candidate be evaluated with recorded measurements; a pre-measured candidate list with explicit metrics makes the completeness check (100% evaluated) and the adoption threshold (10%) mechanical rather than judgmental.

**Alternatives considered**:
- Hard quota of ≥3 adopted optimizations — rejected by Q3: quota-free completeness is honest; a floor invites fabricated candidates.
- Adopting any non-zero gain — rejected by Q2: invites noise-chasing.

## R5 — Adapter duplication policy

**Decision**: Deduplicate provider-adapter logic only where semantics are identical for every consumer; platform isolation may justify duplication. Each duplication observation in the register gets an individual verdict under constitution Principle III.

**Rationale**: The three adapters (DeepSeek, Z.AI Coding Plan, Moonshot) share a similar file shape (`client`/`errors`/`format`/`ports`) but differ in endpoint, headers (`Bearer` vs raw key), validation envelopes, and failure tables. The Moonshot adapter is deliberately instantiated twice (`moonshotai`, `moonshotai-cn`) with structural platform isolation documented in README — merging across platforms would break that guarantee. Principle III forbids speculative generalization and requires identical semantics before sharing.

**Alternatives considered**:
- Extract a shared HTTP-client module for all adapters now — rejected: semantics differ per provider (headers, envelope classification, timeout behavior); premature abstraction violates Principle III and risks cross-provider coupling.
- Keep everything duplicated unconditionally — rejected: honest per-case verdicts are required; identical-logic cases (if any are found) should share one home.

## R6 — Review method (how a module verdict is earned)

**Decision**: Per-module walkthrough checklist: (1) read the full module; (2) check against constitution Principles I–V (single reason to change, boundaries/imports, extension points, naming/docs, simplicity); (3) verify module documentation matches code (FR-006); (4) check type safety at boundaries (no `any` crossing public contracts); (5) confirm the public contract has automated coverage (constitution workflow); (6) record verdict — `clean` or findings with locations.

**Rationale**: FR-001 requires 100% module coverage and SC-001 requires recorded verdicts; a fixed checklist makes verdicts uniform and auditable instead of impressionistic.

**Alternatives considered**: tool-only scan (lint/depcruise/tests) as "review" — rejected: the spec requires reading with dispositions, not just green gates.

## R7 — Dependency review starting points

**Decision**: Review all declared dependencies; first concrete candidate: `effect@4.1.0` in devDependencies has zero imports in `src/`, `tests/`, and `scripts/` (verified by grep 2026-12-17); `bun.lock` also carries `@effect/platform-node` entries whose necessity needs confirmation. Candidate action: remove if nothing pulls it; `bun install` then regenerates the lock; full gate suite must stay green.

**Rationale**: FR-009 requires every existing dependency to be justified or removed; an unused devDependency inflates install time and lock surface for no benefit (constitution Architecture Standards: minimal runtime dependencies; standard library preferred).

**Alternatives considered**: keep `effect` "in case it's needed later" — rejected: YAGNI (constitution V); re-adding a dependency later is cheap.
