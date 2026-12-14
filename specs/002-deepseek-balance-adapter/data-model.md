# Phase 1 Data Model: DeepSeek Balance Adapter

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Date**: 2026-12-14
**Related contract**: [contracts/deepseek-balance.md](./contracts/deepseek-balance.md)

## Ownership and boundaries

| Layer | Owns | Must not own |
|-------|------|--------------|
| `src/core` | Foundation adapter contract, DTOs, state machine, validation | DeepSeek fields, HTTP, credentials, formatting |
| `src/providers/deepseek` | DeepSeek response validation, display normalization, HTTP call, timeout/cancellation, safe failure mapping | OpenCode SDK, `process.env`, GUI, RPC, server composition, persistent cache |
| `src/providers/index.ts` | Production catalog factory | Concrete OpenCode SDK calls or credentials |
| `src/server/credentials.ts` | Resolving the active credential from OpenCode provider/integration APIs | Provider response parsing or display formatting |
| `src/server/plugin.ts` / `index.ts` | Passing plugin context to the adapter factory and composing production adapters | DeepSeek parsing/formatting |
| `src/gui`, `src/rpc.ts` | Unchanged consumers of normalized `ProviderStatusResult` | Any DeepSeek-specific parsing or credential access |

## DeepSeek wire response (untrusted input)

```ts
interface DeepSeekBalanceResponse {
  readonly is_available?: unknown
  readonly balance_infos?: unknown
}
```

The response body crosses the network boundary as `unknown` and must be validated before
use. Expected shape per [Get User Balance](https://api-docs.deepseek.com/api/get-user-balance):

| Wire field | Type | Rule |
|------------|------|------|
| `is_available` | boolean | Required; `true` means the balance is sufficient for API calls, `false` means insufficient. Never inferred from amounts. |
| `balance_infos` | array | Required; must be non-empty. Order is preserved. |
| `balance_infos[].currency` | string | Required; exactly three uppercase ASCII letters (`^[A-Z]{3}$`); unique within the response. |
| `balance_infos[].total_balance` | string | Required; non-negative decimal string matching `^\d+(?:\.\d+)?$`; preserved byte-for-byte for display. |
| `balance_infos[].granted_balance` | string | Required; same amount rule; preserved byte-for-byte. |
| `balance_infos[].topped_up_balance` | string | Required; same amount rule; preserved byte-for-byte. |

Validation rules:

- The top-level JSON value must be a plain object; arrays, primitives, and `null` fail.
- Every listed field is required. Missing `is_available`, missing `balance_infos`, an
  empty list, or a missing field in an entry fails the retrieval. Unknown extra fields
  are ignored for forward compatibility.
- Amounts must be JSON strings, not numbers. `-1.00`, `+1.00`, `1e3`, `" 1.00"`, `"1,00"`,
  `""`, `"1."`, `".50"`, `NaN`, and `Infinity` fail. Any number of fractional digits is
  accepted and kept exactly as reported (for example `"12.3450"` stays `"12.3450"`).
- Currency codes are case-sensitive uppercase letters; invalid codes fail. Any valid
  three-letter code other than `USD` and `CNY` is accepted and displayed with its code
  prefix.
- Duplicate currency codes fail the whole response; no entry may be silently merged or
  dropped.
- `total_balance` is displayed as reported even when it does not equal
  `granted_balance + topped_up_balance`. No recalculation, rounding, currency conversion,
  or defaulting is allowed.
- A `"0.00"` total with `is_available: true` is valid and displayed as reported; a positive
  total with `is_available: false` is also valid and displayed as insufficient.

## Validated domain model

```ts
interface DeepSeekBalanceEntry {
  readonly currency: string
  readonly totalBalance: string
  readonly grantedBalance: string
  readonly toppedUpBalance: string
}

interface DeepSeekBalance {
  readonly isAvailable: boolean
  readonly entries: readonly DeepSeekBalanceEntry[]
}
```

Invariants:

- `entries.length >= 1`.
- Currencies are unique and follow response order.
- Every currency matches `^[A-Z]{3}$`; every amount matches `^\d+(?:\.\d+)?$`.
- No value has been transformed except mapping the wire field names to domain names.

## Display model (foundation contract)

The adapter converts one `DeepSeekBalance` into the unchanged foundation payload:

```ts
interface ProviderStatusPayload {
  readonly pillText: string
  readonly detailText: string
}
```

### Formatting functions

- Amount formatting: `USD` → `$` + amount, `CNY` → `¥` + amount, any other currency →
  `<CODE> ` + amount.
- Pill:
  - `isAvailable: false` → exactly `Insufficient balance`;
  - `isAvailable: true` → formatted `totalBalance` of every entry in response order,
    joined by ` · `.
- Details:
  - each entry produces `<CURRENCY>\nTotal balance: <formatted total>\nGranted balance:
    <formatted granted>\nTopped-up balance: <formatted topped-up>`;
  - blocks join with `\n\n`;
  - append `\n\nSufficient for API calls: Yes` or
    `\n\nSufficient for API calls: No`, according to `isAvailable`;
  - no trailing newline.

Formatting is locale-independent. `Intl.NumberFormat`, `Number`, and `parseFloat` are not
used because they could round, regroup, or alter reported digits.

## Credential model (server-side only)

```ts
interface DeepSeekCredentialSource {
  resolveApiKey(signal: AbortSignal): Promise<string | undefined>
}
```

Resolution chain in the production server composition:

```text
active providerID = "deepseek"
  -> ctx.provider.get({ providerID: "deepseek" })
  -> Provider.Info.integrationID (observed: "deepseek")
  -> ctx.integration.connection.active(integrationID)
  -> ctx.integration.connection.resolve(connection)
  -> Credential.Value (accept type "key" with non-empty key)
```

Rules:

- Resolved from the active connection on every retrieval; no cache, persistence, or
  plugin setting. A credential change or removal is observed no later than the next
  retrieval.
- Environment-backed connections are resolved by OpenCode's connection resolution when
  active; the plugin never reads `process.env` directly.
- Stored environment-backed or key credentials are both represented as a key string
  returned by the server-side resolver. Only that key is passed to the adapter's HTTP
  request; it is never placed in `ProviderStatusPayload`, `ErrorDetail`, RPC output, GUI
  state, logs, or persistent storage.
- Missing provider record, missing `integrationID`, missing active connection,
  undefined credential, non-key credential, empty/whitespace key, or a non-abort lookup
  failure resolves to `undefined`, which produces the missing-key failure.
- Caller cancellation rejects with an abort error; it is not treated as a missing key.
- The integration connection APIs do not accept an abort signal; the resolver checks
  cancellation before and after lookup, and the adapter's 10-second guard bounds the whole
  retrieval.

## Failure model

```ts
interface ErrorDetail {
  readonly message: string
  readonly code?: string
}
```

| Condition | Resulting state (foundation) | Exact safe message | Optional code |
|-----------|------------------------------|--------------------|---------------|
| No usable active credential | first failure `failed`; later `stale` | `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.` | `deepseek.credential_missing` |
| HTTP 401/403 | `failed` / `stale` | `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.` | `deepseek.credential_rejected` |
| HTTP 402 | `failed` / `stale` | `DeepSeek reports insufficient balance.` | `deepseek.insufficient_balance` |
| HTTP 429 | `failed` / `stale` | `DeepSeek rate limit reached. Try again later.` | `deepseek.rate_limited` |
| 10-second timeout, network/transport failure, HTTP 5xx | `failed` / `stale` | `DeepSeek is temporarily unavailable. Try again later.` | `deepseek.unavailable` |
| Malformed/incomplete response, invalid amount/currency, duplicate currency, empty list, other HTTP status | `failed` / `stale` | `DeepSeek returned an unexpected balance response.` | `deepseek.unexpected_response` |
| Caller abort | not a user-visible state change | rejection with abort error | none |

Rules:

- Expected failures throw `ProviderAdapterError`. The foundation `StatusService` maps them
  to `ErrorDetail`; unexpected thrown values become the existing generic fallback.
- No raw response text, API key, authorization header, or transport stack trace is
  included in errors or logs.
- A successful 200 response with `is_available: false` is a `loaded` result whose pill is
  `Insufficient balance`; it is never mapped to the `failed` state.

## State and lifecycle

This feature adds no new controller states or transitions. Existing foundation behavior
applies to the DeepSeek target:

| From | Event | To | Notes |
|------|-------|----|-------|
| hidden | Select a model with `providerID: "deepseek"` | retrieving | Catalog lists `deepseek`; new controller starts retrieval |
| retrieving | Valid response | loaded | Pill/detail text from DeepSeek balance; `lastSuccessAt` set |
| retrieving | Expected failure | failed | Pill `Failed to get data!`; modal shows the safe message |
| loaded | Refresh succeeds | loaded | Pill/detail updated; last success time replaced |
| loaded | Refresh fails | stale | Last successful DeepSeek payload retained; error reason stored |
| failed | Retry succeeds | loaded | Error cleared |
| stale | Retry succeeds | loaded | Stale cleared; fresh balance shown |
| any | Target/session/model changes or provider is not `deepseek` | hidden / new target | Old controller aborted and disposed; no retained balance |

No DeepSeek balance or credential is persisted in `Store.global`, `Store.session`, or
the plugin storage API.

## Production catalog and RPC projection

- Production catalog: one adapter with `providerID: "deepseek"`, created at plugin setup
  with server-injected credential source and HTTP transport.
- `listProviders` RPC output: `{ providerIDs: ["deepseek"] }`.
- `fetchStatus` RPC input remains `{ providerID: string }`; output remains the unchanged
  `ProviderStatusResult`.
- Unknown providers return `unsupported`; the GUI hides the pill and makes no DeepSeek
  request.
