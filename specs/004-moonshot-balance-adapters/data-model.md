# Data Model: Moonshot Balance Adapters

Feature: `/specs/004-moonshot-balance-adapters/spec.md` · Date: 2026-12-14

Covers the wire shape, the domain model, the platform configuration, the display
projection, the credential, and the failure model for both adapters. Display copy and
validation thresholds are normative and mirror the contract
[contracts/moonshot-balance.md](./contracts/moonshot-balance.md).

## 1. Platform configuration (constant per adapter instance)

| Field | `moonshotai` (global) | `moonshotai-cn` (China) |
|---|---|---|
| `providerID` | `"moonshotai"` | `"moonshotai-cn"` |
| `displayName` | `"Moonshot AI"` | `"Moonshot AI (China)"` |
| `balanceUrl` | `https://api.moonshot.ai/v1/users/me/balance` | `https://api.moonshot.cn/v1/users/me/balance` |
| `currencyCode` | `"USD"` | `"CNY"` |
| `currencySymbol` | `"$"` | `"¥"` |

These are the only values that differ between the two adapter instances; everything else
in this document is shared behavior. The response carries no currency field — the
displayed currency is always the platform constant.

## 2. Wire model (untrusted, per retrieval)

`GET <balanceUrl>` → HTTP JSON body:

```json
{
  "code": 0,
  "data": {
    "available_balance": 49.58894,
    "voucher_balance": 46.58893,
    "cash_balance": 3.00001
  },
  "scode": "0x0",
  "status": true
}
```

| Field | Type | Meaning / rule |
|---|---|---|
| `code` | number | `0` indicates success (documented). Any other number, or a missing/non-numeric `code`, fails the response. |
| `data` | object | Holds the three balance figures. Non-object (incl. missing/array/null) fails. |
| `data.available_balance` | number | Spendable balance (cash + voucher). Documented: ≤ 0 blocks inference calls. May be `0` or negative. |
| `data.voucher_balance` | number | Free-credit balance; documented non-negative, but any finite value is accepted and displayed as reported. |
| `data.cash_balance` | number | Paid balance; documented to be possibly negative (owed money). |
| `scode`, `status`, unknown fields | any | Ignored — no documented semantics. |

Each of the three figures must be `typeof "number"` and finite (`NaN`/`±Infinity` fail;
JSON itself cannot produce them, but defensive checks pin the contract). Negative values
are valid data everywhere. There are no string figures: a string `"49.58894"` fails
(unlike the DeepSeek string-based contract).

## 3. Domain model (validated)

```text
MoonshotBalance {
  availableBalance: number   // required, finite, any sign
  voucherBalance: number     // required, finite, any sign
  cashBalance: number        // required, finite, any sign
}
```

- Values are carried exactly as reported; nothing is derived except the sufficiency
  check in §4. No totals are recomputed (`available` is never recalculated from
  `voucher + cash`), no conversion, no rounding.
- Derived (display-time only): `sufficient = availableBalance > 0`.
- Uniqueness/lifecycle: one immutable snapshot per successful retrieval; never cached or
  shared across targets. The existing status lifecycle owns `loaded → stale → failed`
  transitions and the last-successful-update time; the adapter contributes no state.

## 4. Display projection

Number rendering: shortest exact round-trip decimal form (language default `String`),
no `Intl`, no rounding, no grouping; `-` prefix for negative values placed before the
currency symbol.

### Pill (`pillText`, one line)

| Condition | Text |
|---|---|
| `availableBalance > 0` | `<symbol><available>` — e.g. `$49.58894` / `¥49.58894` |
| `availableBalance <= 0` | `Insufficient balance` (loaded state, not a failure) |

### Modal (`detailText`)

Sufficient case (global platform):

```text
USD
Available balance: $49.58894
Voucher balance: $46.58893
Cash balance: $3.00001

Sufficient for API calls: Yes
```

Rules: first line is the platform `currencyCode`; then exactly the labels
`Available balance:`, `Voucher balance:`, `Cash balance:` with `<symbol><amount>`
(negative cash renders `-$2.5`); one blank line; exactly one final line
`Sufficient for API calls: Yes|No` derived from §3. No trailing newline.

### Modal title

No adapter-supplied title: Moonshot exposes no subscription name, so the existing
generic loaded/stale titles stay (no `detailTitle` in the payload).

## 5. Credential model

- `Moonshot Credential`: the API key of the active connection for one provider
  (`moonshotai` or `moonshotai-cn`) — stored key (provider connect flow) or
  environment-backed key (`MOONSHOT_API_KEY`) when active. Resolved per retrieval,
  never cached or persisted, used only in the outgoing `Authorization: Bearer <key>`
  header, never exposed to the GUI or logs.
- Platform keys are mutually isolated (documented): each instance receives only its own
  platform's credential source, so cross-platform use is structurally impossible; the
  service still rejects mismatched keys with HTTP 401, which maps to `credentialRejected`.

## 6. Failure model

`ProviderAdapterError` with a fixed safe message and a stable code
`<providerID>.<kind>`:

| Kind | Trigger | Global message | China message |
|---|---|---|---|
| `credential_missing` | No key resolvable | `Moonshot AI API key is not configured. Connect the Moonshot AI provider in OpenCode.` | `Moonshot AI (China) API key is not configured. Connect the Moonshot AI (China) provider in OpenCode.` |
| `credential_rejected` | HTTP 401/403 | `Moonshot AI rejected the API key. Reconnect the Moonshot AI provider in OpenCode.` | `Moonshot AI (China) rejected the API key. Reconnect the Moonshot AI (China) provider in OpenCode.` |
| `rate_limited` | HTTP 429 | `Moonshot AI rate limit reached. Try again later.` | `Moonshot AI (China) rate limit reached. Try again later.` |
| `unavailable` | Timeout (>10 s), transport failure, HTTP 5xx | `Moonshot AI is temporarily unavailable. Try again later.` | `Moonshot AI (China) is temporarily unavailable. Try again later.` |
| `unexpected_response` | Malformed envelope/figures, parse failure, other non-200 | `Moonshot AI returned an unexpected balance response.` | `Moonshot AI (China) returned an unexpected balance response.` |

No HTTP 402 kind exists: low balance is in-band data (`available_balance ≤ 0` → loaded
`Insufficient balance`), not an error response, on this endpoint. Errors never carry
causes, keys, headers, raw bodies, or transport/parse text.

## 7. State mapping (existing lifecycle, unchanged)

| Adapter outcome | Pill | Modal |
|---|---|---|
| Success | Amount or `Insufficient balance` (loaded) | Breakdown + sufficiency line |
| Expected failure after a success | Last balance preserved (stale) | Last breakdown + safe error reason + last-update note |
| Expected failure on first retrieval | `Failed to get data!` (failed) | Safe error reason |
| Caller cancellation | Abort error propagates; no visible failure state | — |
