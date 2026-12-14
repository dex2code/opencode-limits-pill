# Research: Moonshot Balance Rounded to Hundredths

Feature: `/specs/005-moonshot-round-hundredths/spec.md` · Date: 2026-12-14

Phase 0 output for `/speckit.plan`. The feature is a display-only delta on the
feature-004 Moonshot adapters, so research is local design decision-making: no API,
protocol, or dependency research is needed (the balance endpoint, envelope, and
validation rules are unchanged). All unknowns below were resolved with decisions;
none remain as NEEDS CLARIFICATION (the two spec-level clarifications were settled
during `/speckit.clarify` and are recorded in the spec's Clarifications section).

## R1. Rounding semantics: exact decimal, halves away from zero

**Decision**: Round the *exact decimal* that the platform reported — represented by the
shortest round-trip decimal form of the parsed number (`String(number)`, the form
feature 004 already pinned for rendering) — to two fractional digits, rounding halves
away from zero, and render the result with fixed two decimals.

**Rationale**: The spec's fixtures are decimal literals (`2.125 → 2.13`,
`2.123456 → 2.12`) and SC-004 requires every `x.xx5` fixture to round away from zero.
Binary floating point cannot deliver that with naive numeric rounding, verified
empirically in this repository (Bun 1.4.5 / JSC and Node 22 / V8 agree):

| Input    | `toFixed(2)` | Exact-decimal expected (SC-004) |
|----------|--------------|---------------------------------|
| `2.675`  | `2.67` ✗     | `2.68` (the double is `2.674999…`, but the reported decimal is `2.675`) |
| `1.005`  | `1.00` ✗     | `1.01` |
| `2.125`  | `2.13` ✓     | `2.13` (exact binary tie) |
| `-2.125` | `-2.13` ✓    | `-2.13` |
| `-0.001` | `-0.00` ✗    | `0.00` (FR-005 forbids `-0.00`) |
| `1e21`   | `1e+21` ✗    | fixed two-decimal string, never exponent notation |

Because JSON wires decimals (`2.675` arrives as the literal "2.675" and parses to the
nearest double), "the reported value" for display purposes is the decimal literal —
whose canonical in-memory form is the shortest round-trip string. Rounding on that
string is deterministic, engine-independent, and matches the user's "арифметические
правила" (school decimal arithmetic: `.005` and above round the hundredth away from
zero).

**Alternatives considered**:
- `Number.prototype.toFixed(2)` — rejected: binary artifacts (`2.675`, `1.005` above)
  violate SC-004 outright, produces `-0.00`, and can emit exponent notation.
- Numeric tricks (`Math.round((x + Number.EPSILON) * 100) / 100`) — rejected: the
  epsilon correction does not fix representable-value artifacts (`2.675 * 100` is
  `267.49999999999997`; adding epsilon stays below the threshold), still engine-fragile
  at exact decimal halves, and still yields `-0.00`.
- Third-party decimal libraries (`decimal.js`, `big.js`) — rejected: new runtime
  dependency unjustified for one pure function (constitution: standard library
  preferred; minimal runtime dependencies).

## R2. Implementation vehicle: module-local pure unit with positional string rounding

**Decision**: New pure unit `src/providers/moonshot/round.ts` exposing
`roundToHundredths(amount: number): MoonshotRoundedAmount`
(`{ display: string; isPositive: boolean }`). Algorithm: take `String(|amount|)`,
expand any exponent notation into plain digits, split integer/fraction parts, round by
the third fractional digit (`≥ 5` → increase the hundredth — this single comparison
implements "half away from zero" on magnitude, because both the exact half and anything
above it round up), propagate carries with digit addition, emit `int.frac[0..1]` with
the original sign, and drop the sign when the result is all zeros. Re-exported through
the module's public `index.ts` per the one-entry-point rule.

**Rationale**: Keeps rounding semantics (one reason to change) separate from layout
(`format.ts`) and validation (`balance.ts`), per constitution Principle I. Positional
string arithmetic is total over any finite magnitude without precision loss; integer
cents (`Math.round(x * 100)`) would overflow safe-integer precision for large balances
(`1e21` dollars → `1e23` cents > `Number.MAX_SAFE_INTEGER`) and still needs the same
exponent expansion.

**Alternatives considered**:
- Rounding inside `format.ts` — rejected: mixes numeric semantics with layout; the
  rounding battery deserves its own focused unit tests.
- BigInt-scaled cents — considered and rejected as no simpler: it still requires
  exponent expansion and digit parsing, adds BigInt↔string conversions, and the
  positional algorithm needs no BigInt.
- Shared plugin-wide display/rounding helper — rejected: FR-007 requires other
  providers' display to stay byte-identical; hoisting would invite reuse that the spec
  forbids (constitution Principle III: no speculative generalization).

## R3. Sufficiency verdict basis: the rounded (displayed) value

**Decision**: Both the `Insufficient balance` pill text and the
`Sufficient for API calls: Yes|No` line are derived from the rounded available balance
(`isPositive` of `roundToHundredths(availableBalance)`), replacing feature 004's raw
`availableBalance > 0` checks in `format.ts`.

**Rationale**: User-confirmed clarification (spec Clarifications, session 2026-12-14,
Q1): a displayed `$0.00` must never carry a green verdict, and one figure drives both
display and decision. Boundary outcomes: `0.004` → pill `Insufficient balance`, modal
`$0.00`/`No`; `0` → unchanged `Insufficient balance`/`No`; `-0.001` → `Insufficient
balance`/`No` with `$0.00` (no minus); `0.006` → `$0.01`/`Yes`. The stored snapshot
keeps the raw reported numbers — only the projection changes.

**Alternatives considered**: Verdict from the raw reported value (was the initial
assumption, revised by the user) — rejected in clarify as contradicting the displayed
figure.

## R4. Negative zero and sign handling

**Decision**: Any amount whose rounded result is zero renders `0.00` without a sign,
regardless of the input sign (`-0.001`, `-0.004`, `0`, `-0` → `0.00`). Negative amounts
with a non-zero rounded hundredth keep the minus before the currency symbol
(`-2.125` → `-$2.13`), matching feature 004's sign convention.

**Rationale**: FR-005 forbids `-0.00`; the displayed figure and the verdict must agree
(a `-0.00`-looking spendable amount would contradict `Sufficient for API calls: No`).
Sign dropping falls out of the R2 algorithm (sign applied only when any output digit is
non-zero).

**Alternatives considered**: Preserving the input sign (`-$0.00`) — rejected by FR-005
and the clarify decision.

## R5. Trailing zeros: fixed two decimals everywhere

**Decision**: Rounded amounts always render exactly two fractional digits, including
trailing zeros: `2.1` → `2.10`, `3` → `3.00`, `8` → `8.00`. This also supersedes
feature 004's "shortest exact round-trip decimal form" rendering rule *for Moonshot
amounts only* (where `8` rendered `8`).

**Rationale**: User-confirmed clarification (Clarifications Q2, option A): fixed
decimals keep the modal columns aligned and match the conventional money format.
Locale-independent, no `Intl`, no grouping — unchanged from feature 004.

**Alternatives considered**: Minimal representation without trailing zeros — rejected
in clarify (option B).

## R6. Exponent notation and extreme magnitudes

**Decision**: `String()` may produce exponent forms for very large or tiny finite
numbers (`1e21`, `1.5e-7`); the rounding unit expands exponents into plain digit
strings before rounding, so output is always a fixed two-decimal string — never
scientific notation. Feature 004's risk register already accepted any finite magnitude
as valid data (no invented failures); this decision keeps the display function total.

**Rationale**: The decoder (unchanged) accepts every finite JSON number; the formatter
must therefore produce well-defined output for every finite input without throwing.
Expansion is a small, fully testable string transform pinned in `round.test.ts`.

**Alternatives considered**: Treating huge magnitudes as display errors — rejected:
would invent a failure the service does not define and violate the accepted
feature-004 decision.

## R7. Supersessions and documentation to update in the same change

**Decision**: The following statements are superseded by this feature and must be
updated where they describe *current* behavior (feature-004 spec artifacts remain
historical records of that feature as scoped):

- Spec 004 FR-004/FR-005 ("display as reported, full exact decimal form, no rounding")
  — superseded for `moonshotai`/`moonshotai-cn` only, as declared in spec 005's
  Assumptions and FR-007/FR-008.
- `README.md`: Moonshot section only — lines ~375–376 ("exact reported precision (shortest
  exact decimal form, no rounding) `$49.58894`"), the example block (~384–389), the
  `-$2.5` example (~391), and line ~412 ("rounded." context) — rewritten to the rounded
  rule. The ~179 line ("Amounts are displayed exactly as reported…") is DeepSeek's
  untouched display rule and stays as-is (FR-007).
- `README.ru.md`: mirror of the same claims.
- `src/providers/README.md`: lines ~84, ~230, ~237–238 (Moonshot display section:
  "no rounding", `$49.58894` examples) — rewrite.
- `specs/004-moonshot-balance-adapters/contracts/moonshot-balance.md` display sections
  — superseded by `contracts/moonshot-rounding.md` in this feature; not edited
  retroactively.
- Test fixtures pinned to full precision (`format.test.ts` `$49.58894` expectations,
  contract-suite payload expectations) — updated to rounded expectations (spec SC-007).

**Rationale**: Constitution Principle IV — documentation must be updated in the same
change as the behavior it describes; stale docs are a defect.

**Alternatives considered**: Leaving feature-004 docs untouched — rejected (stale
documentation contradicts shipped behavior).

## R8. Spec example correction made during planning

**Decision**: Fixed one inconsistent example in spec 005 US1 acceptance scenario 5:
`2.1350001` was shown with the expected output `$2.13`; under the stated rule
(round away from zero) it must be `$2.14` (`2.13|50001` > half). The rule text itself
was already unambiguous; only the example output was corrected, plus the wording
"ends exactly at a half" → "ends at or beyond a half". Recorded here for traceability;
no other spec text changed during planning.

**Rationale**: Acceptance scenarios must be executable as written; a contradicting
expected value would fail the fixture while the rule is satisfied.

## R9. No further unknowns

- Endpoint, envelope, credential handling, failure mapping, timeout, lifecycle: carried
  over unchanged from feature 004 — already researched there; no re-verification
  needed (no network/API change in this feature).
- No new runtime dependencies, no storage, no settings, no GUI changes.
- All spec-level decisions (verdict basis, trailing zeros) were resolved during
  `/speckit.clarify`; no NEEDS CLARIFICATION remains.
