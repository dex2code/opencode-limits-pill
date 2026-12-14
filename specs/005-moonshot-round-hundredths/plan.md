# Implementation Plan: Moonshot Balance Rounded to Hundredths

**Branch**: `005-moonshot-round-hundredths` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-moonshot-round-hundredths/spec.md`

## Summary

Change the display precision of the two existing Moonshot pay-as-you-go adapters
(`moonshotai`, `moonshotai-cn`): every shown balance amount — the pill's available
balance and the modal's available/voucher/cash lines — is rounded to exactly two
decimal places using arithmetic rounding (halves away from zero) applied to the exact
reported decimal, rendered with fixed two decimals including trailing zeros
(`2.123456` → `$2.12`, `2.125` → `$2.13`, `2.1` → `$2.10`, `-2.125` → `-$2.13`).

The sufficiency verdict becomes display-driven per the user-confirmed clarification:
the `Insufficient balance` pill text and the `Sufficient for API calls: Yes|No` line
are derived from the same rounded available balance the user sees — a displayed
`0.00` is insufficient (`0.004` → pill `Insufficient balance`, modal `$0.00`/`No`),
a displayed amount above zero is sufficient (`0.006` → `$0.01`/`Yes`). Rounding is
render-time only: the validated snapshot keeps the reported values, and the decoder,
HTTP client, adapter lifecycle, failure mapping, currency copy, and layout are
untouched. Every other provider keeps byte-identical display behavior (FR-007).

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict mode, `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`); Node.js >= 22.12; Bun 1.4.5 (package manager/scripts);
OpenCode Desktop 2.5.1. Unchanged from feature 004.

**Primary Dependencies**: None new. The change lives inside the existing
`src/providers/moonshot/` module; standard-library string arithmetic only (`String()`
plus positional digit manipulation). No `Intl`, no decimal library, no new runtime
dependency. Dev tooling unchanged: Vitest 5.1.2, jsdom 31.3.0, Biome 2.6.11,
dependency-cruiser 18.9.1, Vite 7.3.8.

**Storage**: None. Behavior unchanged: no caching, no persistence, no settings.

**Testing**: Vitest unit tests — a dedicated rounding battery (`round.test.ts`) covering
half-boundaries, negative amounts, negative zero, carry propagation, exponent-notation
inputs (`1e+21`, `1.5e-7`), and fixed two-decimal formatting; updated `format.test.ts`
display fixtures (rounded expectations, verdict-from-rounded cases); the shared contract
suite (`tests/contract/moonshot-adapter.test.ts` × 2 platforms) with updated display
expectations; all other suites (balance, client, adapter, failures, status-integration,
catalog/composition) unchanged and expected to pass as-is.

**Target Platform**: OpenCode Desktop 2.5.1 on macOS, Linux, and Windows; server plugin
runtime. No GUI, RPC, core, or server changes — the payload already carries the final
`pillText`/`detailText` strings.

**Project Type**: Single npm package; OpenCode Desktop plugin. Display-only delta inside
one existing provider module plus documentation updates.

**Performance Goals**: Unchanged (10-second whole-operation guard, existing refresh
schedule). Rounding adds a constant-time pure string transform per render.

**Constraints**: The rounding rule is exact decimal arithmetic on the shortest
round-trip decimal form of the reported number (see [research.md](./research.md) R1):
naive `toFixed` violates SC-004 (`2.675 → 2.67`, `1.005 → 1.00` due to binary
representation). Fixed two decimals everywhere (`$3.00`, `$2.10`); no `-0.00`; verdict
computed from the rounded value, never the raw one (FR-004). Rounding MUST NOT leak to
other providers (FR-007): all changes stay inside the moonshot module.

**Scale/Scope**: One new pure unit (`round.ts`, ~60 lines with tests-only surface),
one modified unit (`format.ts`), updated display fixtures in existing tests, README
precision-claim updates. No new adapters, endpoints, RPC methods, settings, or payload
fields.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Result | Evidence |
|------|--------|----------|
| I. SOLID Design | PASS | Rounding is a separate pure unit with one reason to change (numeric rounding semantics), distinct from `format.ts` (layout/labels) and `balance.ts` (wire validation). The verdict rule lives with the rounding result it consumes; no unit mixes concerns. |
| II. Modular Architecture | PASS | All changes are inside `src/providers/moonshot/`; the new unit is exported through the module's public `index.ts`; dependency direction untouched (`core <- providers <- server`). No new imports, no side effects, no global state. |
| III. Extensibility and Reuse | PASS | No core or GUI branching: the adapters' `ProviderAdapter` contract is unchanged. The rounding unit is deliberately moonshot-local (FR-007 forbids applying it to other providers), so it is not hoisted into a shared display module — no speculative generalization. |
| IV. Self-Documenting Code | PASS | Domain names (`roundToHundredths`, `MoonshotRoundedAmount`), TSDoc on the public contract, normative algorithm + fixtures in [contracts/moonshot-rounding.md](./contracts/moonshot-rounding.md); README precision claims updated in the same change. No `any`. |
| V. Simplicity and Readability | PASS | Standard-library positional string rounding (~60 lines, no dependencies); rejected alternatives (decimal library, `toFixed` variants, BigInt scaling) recorded in research with reasons. Nesting ≤ 3, early returns, minimal exports (one type + functions actually consumed by `format.ts`). |
| Architecture Standards | PASS | New unit gets its own public-contract test file (`tests/unit/providers/moonshot/round.test.ts`); dependency-cruiser, typecheck, Biome unchanged and run via `bun run verify`; no new runtime dependencies; no import-time effects. |
| Development Workflow & Quality Gates | PASS | Spec + plan exist; rounding behavior is fully automatable with plain number fixtures (no doubles needed beyond the existing ones); implementation gated on `bun run verify` and `bun run pack:check`; feature 004 suites expected to pass after the pinned display fixtures are updated (spec SC-007). |
| Governance | PASS | No amendment or complexity exception required. The supersession of spec 004's full-precision display rule (FR-004/FR-005) is a user-requested feature change, recorded in spec 005 and research R7; no code outside the moonshot module changes. |

**Post-design re-evaluation (Phase 1)**: PASS. The data model, contract, and quickstart
are consistent with spec 005 FR-001–FR-008 and SC-001–SC-007, including the
clarified verdict-from-rounded rule. No violation or complexity exception was
introduced by the design; the one spec example fixed during planning (`2.1350001` →
`$2.14`) is recorded in research R7.

## Project Structure

### Documentation (this feature)

```text
specs/005-moonshot-round-hundredths/
├── plan.md                        # This file (/speckit.plan output)
├── research.md                    # Phase 0 decisions: rounding semantics, verdict basis, supersessions
├── data-model.md                  # Rounded-amount model, display projections, state mapping
├── quickstart.md                  # Automated validation + optional live check
├── contracts/
│   └── moonshot-rounding.md       # Display delta contract: algorithm, fixtures, invariants
├── checklists/
│   └── requirements.md            # Specification quality checklist (16/16)
└── tasks.md                       # Phase 2 output (/speckit.tasks; not created here)
```

### Source Code (repository root)

```text
package.json / bun.lock / tsconfig.json / vite.config.ts / vitest.config.ts / biome.json
.dependency-cruiser.cjs
README.md / README.ru.md          # Update Moonshot display claims (full precision → rounded)
src/
├── core/                          # Unchanged
├── rpc.ts                         # Unchanged
├── providers/
│   ├── index.ts                   # Unchanged (catalog, dependency wiring stay identical)
│   ├── README.md                  # Update Moonshot display section
│   ├── deepseek/                  # Unchanged
│   ├── zai-coding-plan/           # Unchanged
│   └── moonshot/                  # Existing module; display precision changes only
│       ├── index.ts               # Re-export the rounding unit's public API
│       ├── constants.ts           # Unchanged (labels, messages, platforms identical)
│       ├── ports.ts               # Unchanged
│       ├── errors.ts              # Unchanged
│       ├── balance.ts             # Unchanged (raw reported numbers, strict validation)
│       ├── round.ts               # NEW: exact decimal rounding to hundredths (pure)
│       ├── format.ts              # MODIFIED: rounded amounts; verdict from rounded value
│       ├── client.ts              # Unchanged
│       └── adapter.ts             # Unchanged
└── server/                        # Unchanged (composition, credentials, status service)

scripts/
└── check-package.ts               # Unchanged (module already allowlisted; new file is inside the prefix)

tests/
├── contract/
│   └── moonshot-adapter.test.ts   # Display expectations updated to rounded output
└── unit/
    └── providers/
        └── moonshot/
            ├── round.test.ts      # NEW: rounding algorithm battery
            ├── format.test.ts     # MODIFIED: rounded fixtures, verdict-from-rounded cases
            ├── balance.test.ts    # Unchanged
            ├── client.test.ts     # Unchanged
            ├── adapter.test.ts    # Unchanged (payload strings come from format)
            ├── adapter-failures.test.ts    # Unchanged
            └── status-integration.test.ts  # Unchanged
```

**Structure Decision**: Single-package plugin, delta confined to the existing moonshot
provider module. `round.ts` is a pure numeric unit (rounding semantics only) consumed by
`format.ts`, which keeps owning layout and label composition. The module's public entry
re-exports the rounding API so the contract suite and unit tests can exercise it without
reaching into internals. Nothing outside the module changes except documentation text.

## Design Outline

### Rounding unit (`src/providers/moonshot/round.ts`)

- `roundToHundredths(amount: number): MoonshotRoundedAmount` — pure, total over every
  finite number; returns `{ display, isPositive }` where `display` is the fixed
  two-decimal string with the sign carried (`"2.13"`, `"-2.13"`, `"0.00"`) and
  `isPositive` says whether the rounded value is greater than zero.
- Algorithm (normative detail in [contracts/moonshot-rounding.md](./contracts/moonshot-rounding.md)):
  1. Take the shortest round-trip decimal via `String(amount)` — this is the exact
     decimal the platform reported after JSON parsing (feature 004 already pinned this
     canonical form for rendering).
  2. Expand exponent notation (`"1e+21"`, `"1.5e-7"`) into plain digits.
  3. Work on magnitude: split integer/fraction digits, round by the third fractional
     digit (≥ 5 rounds up — this is exactly "half away from zero" on magnitude, since
     both the exact half and anything above it round up), propagate the carry with
     digit addition.
  4. Emit `integer.fraction[0..1]` with the original sign; an all-zero result drops the
     sign, so `-0.001` renders `0.00` (never `-0.00`) and reports `isPositive = false`.
- No shared/hoisted helper outside the moonshot module: FR-007 keeps other providers'
  display byte-identical, so the unit is deliberately module-local.

### Display projection (`src/providers/moonshot/format.ts`)

- `formatMoonshotAmount` renders `<symbol><display>` / `-<symbol><display>` from the
  rounded display string (sign before the symbol, as before).
- `formatMoonshotPill` uses `isPositive` of the **rounded** available balance:
  positive → `<symbol><display>`, otherwise exactly `Insufficient balance` (unchanged
  copy). This is the FR-004 verdict rule after clarification: `0.004` → pill
  `Insufficient balance`, `0.006` → pill `$0.01`.
- `formatMoonshotDetails` renders the three rounded labelled lines and derives
  `Sufficient for API calls: Yes|No` from the same rounded `isPositive` — pill and modal
  can never disagree (FR-003). Layout, labels, separators, currency heading: unchanged.

### Unchanged behavior (explicit)

- `balance.ts` validation, `client.ts` HTTP/status classification, `adapter.ts`
  orchestration and the 10-second guard, failure kinds/messages/codes, platform
  configs, catalog registration, server composition: identical to feature 004.
- Stale and failed states keep the last successful **rounded** snapshot; refresh
  re-renders with rounding; an insufficient balance remains a loaded, openable state,
  never a failure.
- DeepSeek, Z.AI Coding Plan, Kimi For Coding, and all other providers: untouched
  (SC-006).

### Test coverage

- `round.test.ts` (new): table-driven battery — spec fixtures (`2.123456`, `49.58894`,
  `2.1449`, `2.125`, `2.1350001`, `2.1250001`), binary-artifact halves (`2.675`,
  `1.005`) rounding away from zero on the decimal, negatives (`-2.125`, `-2.675`,
  `-2.5`, `-8`), negative zero (`-0.001`, `-0.004`), trailing zeros (`2.1`, `3`, `8`),
  zero (`0`, `-0`), carry (`999.995`, `99.999`), exponent inputs (`1e21`, `1.5e-7`,
  `2.5e-3`), and `isPositive` consistency for every case.
- `format.test.ts` (updated): every display fixture asserted as rounded output on both
  platforms; verdict cases (`0.004` → insufficient pill + `No`, `0` → unchanged,
  `-0.001` → insufficient + `$0.00` no minus, `0.006` → `$0.01` + `Yes`); negative cash
  `-$2.13`; pill/modal agreement.
- `moonshot-adapter.test.ts` (updated): payload strings for the standard success
  response now rounded (`$49.59` / `¥49.59`, `$46.59`, `$3.00`); all failure, timeout,
  abort, leak, isolation cases unchanged.
- All other suites: unchanged, must pass as-is (SC-007: 004 fixtures that pinned full
  precision are the ones updated).

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitution violations or complexity exceptions are required. The `round.ts` unit is
the minimal mechanism for the exact-decimal rule (FR-001/SC-004) that `toFixed` cannot
deliver; its size and module-local scope are recorded in research R2 rather than tracked
as a violation.

## Open Risks

| Risk | Handling |
|------|----------|
| `String(number)` may produce exponent notation (`1e+21`, `1.5e-7`), which a naive digit parser would mishandle. | The algorithm expands exponents into plain digits before rounding; `round.test.ts` pins these inputs. Total function — no invented failures for huge/tiny magnitudes (feature 004 accepted such values as valid data). |
| Binary-representation artifacts make `toFixed`-based approaches violate SC-004 (`2.675` → `2.67`). | Exact-decimal positional rounding on the shortest round-trip decimal; empirical evidence in research R1; fixtures pin the decimal-exact outcomes. |
| Feature 004 tests and docs pin full-precision display; stale claims would contradict behavior. | Display fixtures updated in the same change (SC-007); README.md, README.ru.md, src/providers/README.md precision claims updated; supersession recorded in research R7. Spec 004 artifacts stay historical (they document that feature as scoped then). |
| Verdict-from-rounded changes insufficiency behavior near the boundary (`0.004` now insufficient). | Deliberate user-confirmed clarification (spec Clarifications, Q1); FR-004, US3, SC-005 pin it; boundary fixtures in tests; the live-check section of quickstart covers observing it. |
| Someone later "generalizes" the rounding unit to all providers. | FR-007 forbids it; the unit lives inside the moonshot module and is not exported beyond it; dependency-cruiser + catalog tests keep other modules untouched. |

## Generated Artifacts

- [research.md](./research.md) — Phase 0 decisions, empirical evidence, supersessions.
- [data-model.md](./data-model.md) — rounded-amount model, projections, state mapping.
- [contracts/moonshot-rounding.md](./contracts/moonshot-rounding.md) — display delta
  contract: normative algorithm, fixture table, invariants, test mapping.
- [quickstart.md](./quickstart.md) — automated validation and optional live check.
