# Data Model: Codebase Review and Hardening

**Branch**: `008-codebase-review-hardening` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

The feature's only data is the findings register (spec Key Entities), persisted as [findings.md](findings.md) (created in the tasks phase; format per research R2). No product data model changes — the plugin persists nothing and contracts are frozen (see [contracts/frozen-contracts.md](contracts/frozen-contracts.md)).

## Entity: Finding

One recorded review outcome. Identified as `F-###` (zero-padded, stable once assigned).

| Field | Type | Validation rules |
|-------|------|------------------|
| `id` | `F-###` | Unique across the register; never reused, never renumbered |
| `location` | module path + symbol/line reference | Must resolve to a real file in the repository |
| `category` | `defect` \| `tech debt` \| `reliability gap` \| `optimization candidate` | Exactly one; default mapping: defect/reliability → severity `major`, debt → `minor`, context → `note` (R3) |
| `severity` | `major` \| `minor` \| `note` | Exactly one; deviations from the default mapping require a one-line rationale |
| `description` | text | States the problem, not the fix |
| `evidence` | text (observation basis: gate output, code reading, measurement) | Must be reproducible by a reviewer (command output, file/line, or recorded measurement) |
| `disposition` | `fixed` \| `justified` \| `deferred` | Exactly one (FR-002); no finding may stay undispositioned (SC-002) |
| `dispositionEvidence` | text | Conditional, see lifecycle below |
| `followUp` | reference | Required iff `deferred`; names the future specification topic |

### Lifecycle / state transitions

```text
identified ──▶ dispositioned (terminal, append-only)
                ├─ fixed      → requires automated regression coverage that fails without the
                │               fix and passes with it (FR-004), or gate evidence for pure
                │               deletions (e.g., dead code, unused dependency)
                ├─ justified  → requires a rationale naming the upheld documented contract
                │               or project principle (US1 acceptance 3)
                └─ deferred   → requires a named follow-up; no behavior change in this feature
                                (FR-010)
```

Dispositions are append-only: a finding is never deleted or silently re-categorized; corrections are new rows referencing the original ID.

## Entity: ModuleVerdict

One row per enumerated source module — the completeness backbone (FR-001, SC-001).

| Field | Type | Validation rules |
|-------|------|------------------|
| `module` | repository path | Must be part of the enumerated module list (src/core, src/rpc.ts, src/providers/*, src/server/*, src/gui/*, scripts/*, tests/helpers/*, tests/fixtures/*, plus tests suites as reviewed units) |
| `verdict` | `clean` \| finding ID list | `clean` only after the full R6 checklist; every listed ID must exist in Findings |
| `reviewedAgainst` | R6 checklist steps | Implicit; the register records the method once, per research R6 |

**Coverage invariant**: the union of module rows equals 100% of the enumerated module list; the list itself is derived from the repository tree at review time (`find src tests scripts -type f -name '*.ts'` plus `src/gui/manifest/plugin.toml`), so nothing can be silently skipped.

## Entity: FindingsRegister

The aggregate artifact ([findings.md](findings.md)).

| Field | Type | Validation rules |
|-------|------|------------------|
| `moduleVerdicts` | ModuleVerdict[] | Coverage invariant above; SC-001 |
| `findings` | Finding[] | Every ID referenced by a verdict exists; every finding has exactly one disposition; SC-002 |
| `measurementLog` | optimization records | One entry per evaluated optimization candidate (C1–C4 from research R4, plus any found later); SC-005 |

### OptimizationRecord (embedded in measurementLog)

| Field | Type | Validation rules |
|-------|------|------------------|
| `candidate` | ID (C1, C2, …) + description | Non-empty |
| `metric` | what is measured (e.g., test-phase runtime, tarball bytes) | Stated before measurement |
| `before` / `after` | measured values with units | Same metric, same machine conditions; `after` reproduced on re-run |
| `delta` | relative improvement | Adoption requires ≥10% (Q2/FR-007) |
| `outcome` | `adopted` \| `rejected` | `adopted` requires delta ≥10% and reproduced `after`; `rejected` requires the recorded reason (spec US4 acceptance 2) |

## Relationships

- **ModuleVerdict 1 — * Finding**: a verdict lists the finding IDs located in that module; every finding belongs to exactly one module row.
- **FindingsRegister 1 — * ModuleVerdict / * Finding / * OptimizationRecord**: the register is the single authoritative artifact; SC-001/SC-002/SC-005 are checked against it as a whole.
- **Finding → frozen contract (reference)**: a `justified` disposition names the frozen contract or constitution principle it upholds ([contracts/frozen-contracts.md](contracts/frozen-contracts.md), plan G-gates); a `deferred` disposition names the follow-up specification that would change that contract openly.
