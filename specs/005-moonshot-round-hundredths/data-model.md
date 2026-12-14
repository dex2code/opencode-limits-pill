# Data Model: Moonshot Balance Rounded to Hundredths

Feature: `/specs/005-moonshot-round-hundredths/spec.md` · Date: 2026-12-14

Delta over [feature 004's data model](../../004-moonshot-balance-adapters/data-model.md):
the wire model, domain snapshot, platform configuration, credential model, and failure
model are unchanged. This document defines the one new derived value — the rounded
display amount — and how the display projections and state mapping change.

## 1. Unchanged models

- **`MoonshotPlatform`** (constant per instance): `providerID`, `displayName`,
  `balanceUrl`, `currencyCode` (`USD`/`CNY`), `currencySymbol` (`$`/`¥`) — unchanged
  (`src/providers/moonshot/constants.ts`).
- **Wire response**: untrusted JSON envelope (`code = 0`) with three finite JSON-number
  figures `available_balance`, `voucher_balance`, `cash_balance` — unchanged
  (`balance.ts`; validation still happens on raw values, never on rounded ones).
- **`MoonshotBalance`** (domain snapshot): the three reported figures carried exactly as
  parsed; **still raw numbers** — rounding is applied at render time only (spec
  Assumptions; the stale state keeps the raw snapshot and re-rounds on every render,
  which is idempotent).
- **Credential / failure models**: unchanged (`ports.ts`, `errors.ts`).

## 2. New derived value: rounded display amount

Produced only inside the moonshot module (`round.ts`), consumed only by `format.ts`.

```text
MoonshotRoundedAmount {
  display:    string   // fixed two-decimal string, sign carried: "2.13" | "-2.13" | "0.00"
                       // never "-0.00", never exponent notation, no grouping, locale-independent
  isPositive: boolean  // true iff the rounded value is strictly greater than zero
}
```

### `roundToHundredths(amount: number): MoonshotRoundedAmount`

Pure, total over every finite `number` (the decoder guarantees finiteness before
formatting is reached). Normative algorithm and fixture table:
[contracts/moonshot-rounding.md](./contracts/moonshot-rounding.md).

Invariants:

1. `display` always has exactly one `.` and exactly two fractional digits.
2. `display` contains the minus sign iff the rounded value is negative; an all-zero
   result is unsigned (`"0.00"`).
3. `isPositive` is `true` iff the rounded value is strictly positive: `display` has no
   minus sign and is not `"0.00"`. A negative display (`"-2.13"`) and a zero display
   (`"0.00"`) both report `false`.
4. Idempotent source semantics: rounding uses the shortest round-trip decimal of the
   input (`String(amount)`); re-formatting a stored snapshot always yields the same
   output.

## 3. Display projections (changes only)

### Pill (`formatMoonshotPill`)

```text
pill = rounded(availableBalance).isPositive
       ? symbol + rounded.display
       : "Insufficient balance"          // unchanged copy (constants.ts)
```

The verdict input changes from the raw `availableBalance <= 0` (feature 004) to the
rounded `isPositive` (spec FR-004, clarified). Examples: `0.004` → `Insufficient
balance`; `0.006` → `$0.01`.

### Modal (`formatMoonshotDetails`)

Layout, heading, labels, separators, and trailing-newline rules are unchanged
(feature 004 §modal). Changes:

- each amount line renders `label` + `symbol` + `rounded.display` (minus before the
  symbol, as before) for `roundToHundredths(<figure>)`;
- the sufficiency line uses the same `isPositive` of the rounded available balance as
  the pill — pill and modal cannot disagree (spec FR-003).

```text
USD
Available balance: $49.59        <- was $49.58894
Voucher balance: $46.59          <- was $46.58893
Cash balance: $3.00              <- was $3.00001

Sufficient for API calls: Yes
```

## 4. State mapping (delta)

| State | Trigger | Display | Change vs 004 |
|---|---|---|---|
| loading | retrieval started | existing retrieving state | none |
| loaded — sufficient | success, `roundToHundredths(available).isPositive` | pill `<symbol><display>`; modal breakdown + `Yes` | amounts now rounded |
| loaded — insufficient | success, rounded available `≤ 0` (incl. reported values that round to `0.00` from either side) | pill `Insufficient balance`; modal breakdown + `No`; pill remains openable | **boundary now decided by the rounded value** (`0.004` moved from sufficient to insufficient) |
| stale | later refresh failure | last successful rounded snapshot + error reason in modal | snapshot text already rounded at render time |
| failed | any mapped failure | existing failure presentation and safe messages | none |

Failure classification, timeout, cancellation, refresh schedule, and the
first-retrieval-failure (`Failed to get data!`) rule are unchanged.

## 5. Validation rules recap (unchanged, order matters)

1. Decode/validate raw figures (`balance.ts`) — a malformed or unusable figure is the
   unexpected-response failure; rounding is never attempted on unusable values.
2. Snapshot stores raw reported numbers.
3. At render time: `roundToHundredths` per displayed figure; verdict from the rounded
   available balance only.

## 6. Boundary fixture matrix (normative examples)

| Reported available | Rounded display | Pill | `Sufficient` |
|---|---|---|---|
| `0.006` | `$0.01` / `¥0.01` | amount | `Yes` |
| `0.004` | `$0.00` | `Insufficient balance` | `No` |
| `0`     | `$0.00` | `Insufficient balance` | `No` |
| `-0.001` | `$0.00` (no minus) | `Insufficient balance` | `No` |
| `2.123456` | `$2.12` | amount | `Yes` |
| `49.58894` | `$49.59` | amount | `Yes` |
| `2.125` | `$2.13` | amount | `Yes` |
| `2.1350001` | `$2.14` | amount | `Yes` |
| `-2.125` (cash) | `-$2.13` | n/a (cash line) | per available |
| `2.1` | `$2.10` | amount | `Yes` |
| `3` | `$3.00` | amount | `Yes` |
