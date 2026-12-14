# Quickstart: Moonshot Balance Rounded to Hundredths

Feature: `/specs/005-moonshot-round-hundredths/spec.md` · Date: 2026-12-14

Validation guide for the display-rounding delta in the Moonshot adapters. All
normative expectations live in [contracts/moonshot-rounding.md](./contracts/moonshot-rounding.md)
(fixtures §4) and [data-model.md](./data-model.md) (boundary matrix §6) — this guide
references them instead of duplicating.

## Prerequisites

- Bun 1.4.5, Node.js >= 22.12 (see `package.json`).
- No credentials required: the automated suite uses deterministic doubles only.

## Automated validation (required)

```sh
bun run verify          # typecheck + Biome + dependency-cruiser + full test suite + build
bun run pack:check      # package guard (unchanged allowlist must still pass)
```

Targeted runs while iterating:

```sh
bun vitest run tests/unit/providers/moonshot/round.test.ts     # new rounding battery
bun vitest run tests/unit/providers/moonshot/format.test.ts    # projections + boundary verdicts
bun vitest run tests/contract/moonshot-adapter.test.ts         # adapter payloads, both platforms
```

### Expected outcomes

1. `round.test.ts` passes the full fixture table (contracts §4): half-boundaries
   (`2.125` → `2.13`), binary-artifact halves (`2.675` → `2.68`, `1.005` → `1.01`),
   negatives (`-2.125` → `-2.13`), negative zero (`-0.001` → `0.00`), trailing zeros
   (`2.1` → `2.10`, `3` → `3.00`), carry (`999.995` → `1000.00`), exponent inputs
   (`1e21`, `1.5e-7`).
2. `format.test.ts` passes the boundary verdict matrix (data-model §6): `0.004` → pill
   `Insufficient balance` + modal `$0.00`/`No`; `0` unchanged; `-0.001` → no minus;
   `0.006` → `$0.01`/`Yes`; pill and modal available figures identical.
3. The contract suite passes with the standard success fixture rendering
   `$49.59`/`¥49.59`, `$46.59`, `$3.00` (was `$49.58894`/`¥49.58894`, `$46.58893`,
   `$3.00001`).
4. Feature 004 suites (`balance`, `client`, `adapter`, `adapter-failures`,
   `status-integration`, catalog/composition) pass **unchanged** — only display
   fixtures were updated.
5. DeepSeek / Z.AI Coding Plan suites pass byte-identical expectations (SC-006).

## Manual UI check (optional)

The test-only fixture adapter (`tests/fixtures/`, see README) can drive the pill and
modal without live keys:

1. Register the fixture adapter for provider `moonshotai` with a success response whose
   figures carry > 2 decimals, e.g. `available_balance: 49.58894`,
   `voucher_balance: 46.58893`, `cash_balance: 3.00001`.
2. Expected pill: `$49.59`. Expected modal:
   ```text
   USD
   Available balance: $49.59
   Voucher balance: $46.59
   Cash balance: $3.00

   Sufficient for API calls: Yes
   ```
3. Repeat with `available_balance: 0.004` → pill `Insufficient balance`, modal
   `Available balance: $0.00` + `Sufficient for API calls: No`; and with
   `available_balance: 0.006` → pill `$0.01`, `Yes`.
4. Repeat with provider `moonshotai-cn` → same numbers, `CNY` heading and `¥` symbols.
5. Check a DeepSeek or Z.AI Coding Plan provider in the same build: its pill/modal text
   is unchanged.

## Live check (optional, needs a prepaid key)

With a real key for one platform (`opencode auth login` for `moonshotai` or
`moonshotai-cn`):

- The pill shows the account's available balance rounded to two decimals with the
  platform symbol; an account the platform reports below half a cent (`< 0.005`
  available, which rounds to a displayed `$0.00` — exactly `0.005` rounds up to
  `$0.01`) shows `Insufficient balance` instead of a sub-cent amount (per the
  clarified verdict rule).
- No rounding appears anywhere else: error messages, failure states, and stale text
  behave exactly as in feature 004.

> **Status 2026-12-14**: **performed** with a prepaid key of the global platform. Results:
>
> - Raw platform response: `{"code":0,"data":{"available_balance":4.9495897,"voucher_balance":0,"cash_balance":4.9495897}}`.
> - Adapter payload: pill `$4.95`; modal `USD / Available balance: $4.95 / Voucher balance: $0.00 / Cash balance: $4.95 / Sufficient for API calls: Yes`.
> - Verified live: rounding of a 7-digit raw figure (`4.9495897` → `$4.95`, third decimal `9` rounds up), fixed two decimals with trailing zeros for an integer figure (`0` → `$0.00`), verdict from the rounded value (`Yes`), and no credential material in the payload.
> - Platform isolation: the same key sent to `api.moonshot.cn` was rejected — the adapter surfaced the exact safe message `Moonshot AI (China) rejected the API key. Reconnect the Moonshot AI (China) provider in OpenCode.` (documented cross-platform key isolation → `credential_rejected`), so the China formatting could not be observed live; it is covered by the automated suites.

## Done when

- `bun run verify` and `bun run pack:check` pass.
- The fixture table (contracts §4) and boundary matrix (data-model §6) are covered by
  passing tests.
- README.md, README.ru.md, and src/providers/README.md no longer claim full-precision
  Moonshot display (research R7).

## Validation record (2026-12-14, implementation session)

- Baseline before the change: `bun run verify` green (44 test files, 442 tests).
- After the change: `bun run verify` green — typecheck, Biome (109 files),
  dependency-cruiser (52 modules, 94 dependencies, no violations), **45 test files,
  482 tests passed**, production build; `bun run pack:check` green (56 files, built-in
  adapters intact, no fixture leaks).
- Targeted suites: `round.test.ts` 31/31; formatter + adapter + catalog + contract +
  status-integration suites all green (156/156 at the US3 gate).
- The live check below was **not performed** in this session: no prepaid key for either
  Moonshot platform is configured in this environment. Skipped per its own terms.
