# Quickstart: Codebase Review and Hardening

**Branch**: `008-codebase-review-hardening` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

Validation guide for the completed feature. Everything runs from the repository root with the standard toolchain (Node.js >= 22.12, Bun 1.4.5, `bun install` once). Behavior is preserved by design, so **no OpenCode Desktop manual session is required**: the deterministic-double suite plus the gates below are the acceptance evidence (spec Assumptions).

## Prerequisites

```bash
bun install
```

Reference artifacts: [findings.md](findings.md) (register — created in the tasks phase), [data-model.md](data-model.md) (register format), [contracts/frozen-contracts.md](contracts/frozen-contracts.md) (what must not change), [research.md](research.md) (decisions R1–R7).

## 1. Quality gates: single run, zero warnings, zero failures (SC-003, FR-005)

```bash
bun run verify
```

Expected: typecheck (server + window half), Biome, dependency-cruiser, Vitest, and the Psychoscript emit all pass; Biome reports **0 warnings** — baseline had exactly 1 (`noExplicitAny` in `src/gui/contract.d.ts:292`, eliminated in code per research R1; suppressions are forbidden).

## 2. Package guard (FR-009, frozen contracts §1)

```bash
bun run pack:check
```

Expected: exports and npm tarball contents verified; `specs/` (including the findings register) stays out of the package; no new runtime dependency appears in `package.json` dependencies.

## 3. Findings register completeness (SC-001, SC-002)

Enumerate the reviewed universe and compare against the register's Module Verdicts table:

```bash
find src tests scripts -type f \( -name '*.ts' -o -name '*.toml' \) | sort
```

Expected: every listed module has a row in [findings.md](findings.md) marked `clean` or referencing finding IDs; every finding row carries exactly one disposition (`fixed` / `justified` / `deferred`) with evidence. Spot-check per US1: pick any three findings — each location resolves in the repository, each category matches the taxonomy (defect / tech debt / reliability gap / optimization candidate).

## 4. Regression suite unchanged (SC-006, FR-003)

```bash
bun run test
```

Expected: all suites green. The suite must contain at least the 481 baseline checks (43 files, 2026-12-17); new regression tests added by fixes (FR-004) grow the count but remove nothing — no previously passing documented expectation was deleted or weakened (diff the suite against `007` if in doubt).

## 5. Failure-matrix coverage is gapless (SC-004, FR-008)

For each supported provider, every documented failure condition (frozen contracts §3) has automated coverage asserting the exact documented message and code:

```bash
bun run test -- tests/contract
```

Expected: contract suite covers credential missing/rejected, rate limited, unavailable, unexpected response, and the loaded insufficient-balance states per provider; the adversarial secret-bearing response test (helpers' `secret`) stays green — nothing user-visible ever contains key material.

## 6. Optimization record is complete and reproducible (SC-005, FR-007)

Open the measurement log in [findings.md](findings.md): every optimization candidate identified by the review (at minimum C1–C4 from research R4, plus any found later) has a metric, before/after values, and an outcome. Reproduce any adopted measurement, e.g. for the test-phase metric:

```bash
bun run test   # compare against the recorded `after` value; improvement ≥10% and reproducible
```

Expected: adopted entries reproduce on re-run; rejected entries record why. If no candidate reached the 10% threshold, the log records the rejections with measurements — that satisfies SC-005 (completeness-based per clarification Q3).

## 7. Documentation sync (FR-006)

Spot-check per US3: for any module whose code changed in a fix, its module README (src/core, src/server, src/gui, src/providers) and the main README match the current behavior — updated in the same change, no stale statements left.

## Acceptance summary

| # | Scenario | Pass condition |
|---|----------|----------------|
| 1 | Gates in one run | `bun run verify` green, 0 warnings |
| 2 | Package guard | `pack:check` green, no new runtime deps |
| 3 | Register completeness | 100% modules verdict-ed; 100% findings dispositioned |
| 4 | Regression suite | all green, baseline 481 checks intact |
| 5 | Failure matrix | gapless per-provider coverage |
| 6 | Optimization log | all candidates measured; adopted = ≥10% reproduced |
| 7 | Docs sync | module docs match code |
