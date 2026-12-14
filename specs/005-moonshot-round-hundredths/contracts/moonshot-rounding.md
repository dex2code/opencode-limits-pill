# Contract: Moonshot Display Rounding (Hundredths)

Feature: `/specs/005-moonshot-round-hundredths/spec.md` · Date: 2026-12-14

Display delta contract for the two Moonshot pay-as-you-go adapters (`moonshotai`,
`moonshotai-cn`). This contract **supersedes the display-precision statements** of
[feature 004's adapter contract](../../004-moonshot-balance-adapters/contracts/moonshot-balance.md)
(§ shortest exact round-trip rendering, raw-value sufficiency derivation) for these two
providers only. Everything that contract defines — identity, platform configuration,
ports, HTTP request, response validation, failures, registration, contract suite —
remains in force unchanged. Traceability: spec FR-001–FR-008, SC-001–SC-005.

## 1. Public API (module `src/providers/moonshot/`)

```ts
interface MoonshotRoundedAmount {
  /** Fixed two-decimal display string, sign carried: "2.13" | "-2.13" | "0.00". */
  readonly display: string
  /** True iff the rounded value is strictly greater than zero. */
  readonly isPositive: boolean
}

/** Pure, total over every finite number. */
function roundToHundredths(amount: number): MoonshotRoundedAmount
```

Exported through the module's public entry (`src/providers/moonshot/index.ts`);
consumed by `format.ts`; not imported by any other module (FR-007 keeps the change
moonshot-local). No other public surface changes: platform configs, adapter factory,
ports, failure kinds/messages, and the `ProviderAdapter` payload shape are identical to
feature 004.

## 2. Normative rounding algorithm

Input: any finite `number` (the decoder rejects non-finite values before formatting).

1. **Decimal source**: the shortest round-trip decimal of the input — `String(amount)`.
   This is the exact decimal the platform reported after JSON parsing (feature 004
   pinned this canonical form; research R1).
2. **Exponent expansion**: if the string uses exponent notation (`"1e+21"`,
   `"1.5e-7"`, `"2.5e-3"`), expand it into plain decimal digits first. Output is never
   exponent notation.
3. **Magnitude space**: drop the sign; work on the digit string `int.frac`.
4. **Round**: let `d3` be the third fractional digit and `tail` everything after it.
   The rounded value increases by one hundredth iff `d3 ≥ 5` (an exact half and
   anything above both round away from zero; below `.005` rounds toward zero).
5. **Carry**: propagate the increment through the fraction and integer digits
   (`99.995` → `100.00`).
6. **Emit**: `int.frac[0]frac[1]` with exactly two fractional digits.
7. **Sign**: re-attach `-` iff the result is non-zero and the input was negative. An
   all-zero result is `"0.00"` — never `"-0.00"` (FR-005).
8. **isPositive**: `true` iff the rounded value is strictly greater than zero — the final magnitude has a non-zero digit **and** the input was non-negative. A negative amount, however small its magnitude (even one that rounds to zero), is never positive.

No `Intl`, no grouping separators, no locale dependence, no currency conversion, no
summing or derivation of one figure from another (only the FR-004 verdict derivation).

## 3. Display projection

### Pill (loaded state)

```text
pill = isPositive(roundToHundredths(available_balance))
       ? currencySymbol + display
       : "Insufficient balance"      // unchanged copy
```

### Modal (loaded/stale state)

Unchanged layout; every amount is the rounded display string; the sufficiency line uses
the same rounded `isPositive` as the pill:

```text
<USD|CNY>
Available balance: <symbol><display>
Voucher balance: <symbol><display>
Cash balance: <symbol><display>

Sufficient for API calls: <Yes|No>
```

Negative amounts: `-` before the symbol (`-$2.13`). Pill and modal show the identical
available-balance figure for the same snapshot (FR-003).

## 4. Fixture table (acceptance; both platforms where amount is shown)

| Reported figure | `display` | Note |
|---|---|---|
| `2.123456` | `2.12` | spec input example (FR-001) |
| `49.58894` | `49.59` | third decimal `8` rounds up |
| `3.1449` | `3.14` | third decimal `4` keeps the hundredth |
| `2.125` | `2.13` | exact half → away from zero |
| `2.675` | `2.68` | binary-artifact half; decimal rule wins (SC-004) |
| `1.005` | `1.01` | binary-artifact half |
| `2.1350001` | `2.14` | above half |
| `2.1250001` | `2.13` | above half |
| `-2.125` | `-2.13` | magnitude rounds away from zero; sign kept |
| `-2.675` | `-2.68` | magnitude rule on the decimal |
| `-2.5` | `-2.50` | negative with trailing zero |
| `2.1` | `2.10` | trailing zero (clarify Q2: fixed decimals) |
| `3` | `3.00` | integer input |
| `8` | `8.00` | integer input (supersedes 004's `8`) |
| `0.004` | `0.00` | `isPositive = false` → verdict `No` / `Insufficient balance` |
| `0.006` | `0.01` | `isPositive = true` → verdict `Yes` |
| `-0.001` | `0.00` | no minus on rounded zero (FR-005) |
| `-0.004` | `0.00` | no minus |
| `0` / `-0` | `0.00` | boundary: insufficient |
| `999.995` | `1000.00` | carry propagation |
| `20.004` | `20.00` | refresh example (US1.6); still `isPositive = true` |
| `1e21` | `1000000000000000000000.00` | exponent expansion, no scientific notation |
| `1.5e-7` | `0.00` | tiny magnitude |

Boundary verdict matrix (available balance):

| Reported available | Pill | `Sufficient for API calls` |
|---|---|---|
| `0.004` | `Insufficient balance` | `No` |
| `0` | `Insufficient balance` | `No` |
| `-0.001` | `Insufficient balance` | `No` |
| `0.006` | `$0.01` / `¥0.01` | `Yes` |

## 5. Invariants (checked by the test suites)

1. Moonshot pill/modal amounts always show exactly two fractional digits; a Moonshot
   display never shows more or fewer (SC-001).
2. Values with ≤ 2 fractional digits are numerically unchanged by rounding; formatting
   still pads to two digits (SC-002).
3. All `x.xx5` and `x.xx5…` fixtures round away from zero, positive and negative; no
   rounded-to-zero negative renders with a minus sign (SC-004).
4. Modal amounts equal pill amounts for the same snapshot; modal voucher/cash use the
   same rule (SC-003).
5. Verdict text (`Insufficient balance`, `Sufficient for API calls: Yes|No`) follows the
   rounded displayed value, never the raw precision (SC-005).
6. Non-Moonshot providers' display output is unchanged: all rounding code lives inside
   `src/providers/moonshot/` and nothing else imports it (SC-006; enforced by
   dependency-cruiser + catalog tests).
7. Failure payloads (`Failed to get data!`, safe per-platform messages, stale reasons)
   contain no amounts and are byte-identical to feature 004.

## 6. Test mapping

| Suite | Scope |
|---|---|
| `tests/unit/providers/moonshot/round.test.ts` (new) | §2 algorithm + §4 fixture table incl. carries, exponent inputs, negative zero, `isPositive` consistency |
| `tests/unit/providers/moonshot/format.test.ts` (updated) | §3 projections, boundary verdict matrix, pill/modal agreement, both platforms |
| `tests/unit/providers/moonshot/adapter.test.ts` + `tests/unit/providers/moonshot/status-integration.test.ts` (updated) | end-to-end payload strings: standard success fixture now `$49.59`/`¥49.59`, `$46.59`, `$3.00` (adapter payload block and RPC pill literals); all failure/timeout/abort/leak/isolation cases unchanged |
| `tests/unit/providers/moonshot/adapter-failures.test.ts`, `tests/unit/providers/production-catalog.test.ts`, `tests/unit/providers/extensibility.test.ts` (updated) | pill-literal fixtures only — `$49.58894`/`¥49.58894` → `$49.59`/`¥49.59` (SC-007) |
| `tests/contract/moonshot-adapter.test.ts` | unchanged — asserts payload shape only (non-empty single-line pill, detail text), so no fixture updates were needed |
| all other suites | unchanged and passing (wire/validation/credential fixtures carry raw reported values by design) |
