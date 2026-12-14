# Providers

Provider adapters are the only place that knows a provider's subscription or balance
shape. They normalize provider-specific data into display-ready `pillText` and
`detailText` through the core `ProviderAdapter` contract. The production catalog in
`src/providers/index.ts` currently registers two built-in adapters: DeepSeek (`deepseek`)
and Z.AI Coding Plan (`zai-coding-plan`). The test-only fixture adapter lives under
`tests/fixtures/` and is never published.

## Production catalog

- `createProductionAdapters(dependencies)` builds the production adapter list.
- `ProductionAdapterDependencies` currently has two fields: `deepseek` (credential source
  - HTTP transport) and `zaiCodingPlan` (credential source + HTTP transport + clock),
    injected by the server composition root (`src/server/index.ts`).
- Adding a built-in provider means adding a `src/providers/<provider-id>/` module and one
  registration entry in this factory. No GUI, RPC, server, or core changes are required.

## DeepSeek adapter (`src/providers/deepseek/`)

### Module layout

| File           | Responsibility                                                                                                                                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `constants.ts` | All provider-specific data: provider ID, fixed endpoint URL/method, 10-second timeout, header names/values, response field names, currency/amount patterns, currency prefix map, display labels/separators/sufficiency copy, HTTP status constants, safe failure messages and stable codes |
| `ports.ts`     | Narrow injected ports: `DeepSeekCredentialSource`, `DeepSeekFetch`, request/response shapes, `DeepSeekAdapterDependencies`                                                                                                                                                                 |
| `errors.ts`    | `DeepSeekFailureKind`, `createDeepSeekFailure(kind)` (throws `ProviderAdapterError` with fixed message + code and no raw cause), `createAbortError()`                                                                                                                                      |
| `balance.ts`   | Strict untrusted-response decoder `decodeDeepSeekBalance` producing `DeepSeekBalance` / `DeepSeekBalanceEntry`                                                                                                                                                                             |
| `format.ts`    | Pure text formatting: `formatDeepSeekAmount`, `formatDeepSeekPill`, `formatDeepSeekDetails`                                                                                                                                                                                                |
| `client.ts`    | `fetchDeepSeekBalance` — fixed endpoint GET, status classification, cancellation checks, JSON parsing/validation via injected transport                                                                                                                                                    |
| `adapter.ts`   | `DeepSeekBalanceAdapter` — per-retrieval credential resolution, retrieval, whole-operation 10-second timeout/cancellation guard, formatted payload                                                                                                                                         |
| `index.ts`     | Public entry: `DEEPSEEK_PROVIDER_ID`, `DEEPSEEK_BALANCE_TIMEOUT_MS`, port types, `createDeepSeekAdapter`                                                                                                                                                                                   |

The module imports only `src/core` and its own files. It never imports the OpenCode SDK,
GUI, server, or RPC, never reads `process.env`, and never logs.

### Identity and registration

- `providerID` is exactly `deepseek`. Other provider IDs, including providers serving
  DeepSeek models under a different identifier or custom endpoints, are not matched.
- The production catalog registers exactly one adapter for `deepseek`.
- No plugin-specific key, credential setting, or provider options exist.

### Credentials and HTTP request

- Credentials arrive through `DeepSeekCredentialSource.resolveApiKey(signal)`. The server
  composition resolves the active connection for the official `deepseek` provider through
  OpenCode's `provider.get` → `integrationID` → `integration.connection.active` →
  `integration.connection.resolve` chain. Both stored key connections and active
  environment-backed connections are accepted when they resolve to a key credential.
- The key is resolved on every retrieval, never cached or persisted, and used only in the
  outgoing `Authorization: Bearer <key>` header.
- Request: `GET https://api.deepseek.com/user/balance` with `Accept: application/json`.
  Provider `settings.baseURL`, custom endpoints, and chat proxies are ignored.
- Transport is injected through the minimal `DeepSeekFetch` port; production injects
  `globalThis.fetch`.
- No retries and no persistent or cross-request cache. The GUI controller owns refresh
  scheduling; each controller retrieval triggers one balance request.
- Each retrieval is bounded by `DEEPSEEK_BALANCE_TIMEOUT_MS = 10_000` across credential
  resolution, HTTP, JSON parsing, and validation. The adapter links a request-scoped
  `AbortController` to the caller signal, races the retrieval against a timeout timer, and
  clears the timer/listener in `finally`, so even a transport that ignores abort cannot
  keep the pill retrieving past 10 seconds.
- Caller cancellation rejects with an `AbortError` and is not converted into a visible
  failure; timeout, transport failure, or HTTP 5xx becomes the safe unavailable failure.

### Response validation

`decodeDeepSeekBalance` validates untrusted JSON strictly and returns `undefined` (mapped
to the unexpected-response failure) when any rule fails:

- top-level is a plain object;
- `is_available` is a boolean (required);
- `balance_infos` is a non-empty array (required);
- each entry is a plain object with string `currency`, `total_balance`, `granted_balance`,
  and `topped_up_balance`;
- `currency` matches `^[A-Z]{3}$` and is unique within the response;
- each amount matches `^\d+(?:\.\d+)?$` (non-negative decimal string, any number of
  fractional digits; signs, whitespace, exponents, commas, and numeric JSON values fail).

Entry order is preserved; unknown extra properties are ignored; amounts remain exact
strings (no parsing, rounding, padding, summation, conversion, or recalculation).
`is_available` alone determines sufficiency: `"0.00"` with `true` is valid, and a positive
total with `false` is valid and displayed as insufficient. A `total_balance` that differs
from `granted_balance + topped_up_balance` is displayed as reported.

### Display formatting

- Amount: `USD` → `$<amount>`, `CNY` → `¥<amount>`, any other valid three-letter code →
  `<CODE> <amount>` (for example `EUR 12.00`). Formatting is locale-independent and does
  not use `Intl`, `Number`, or `parseFloat`.
- Pill when `is_available` is `true`: each entry's formatted `total_balance` in response
  order joined by `·` (space, U+00B7, space) — for example `$110.00`, `¥50.00`,
  `¥50.00 · $110.00`, `EUR 12.00`.
- Pill when `is_available` is `false`: exactly `Insufficient balance` (a `loaded` payload,
  never a failure).
- Details: one block per currency in response order separated by one blank line:

```text
<CURRENCY>
Total balance: <formatted total_balance>
Granted balance: <formatted granted_balance>
Topped-up balance: <formatted topped_up_balance>
```

After one blank line following the last block, exactly one line
`Sufficient for API calls: Yes` or `Sufficient for API calls: No` based on
`is_available`. No trailing newline.

The adapter presents prepaid balance only: no percentage, spend period, quota reset or
renewal time, token quota, concurrency limit, usage history, or top-up action.

### Failure mapping

All messages and codes live in `constants.ts`; thrown errors never attach raw causes,
credentials, headers, response bodies, or transport/parse text.

| Condition                                                                                       | Message                                                                          | Code                            |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------- |
| Missing/empty/unresolvable key, key lookup failure                                              | `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.` | `deepseek.credential_missing`   |
| HTTP 401/403                                                                                    | `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.`    | `deepseek.credential_rejected`  |
| HTTP 402                                                                                        | `DeepSeek reports insufficient balance.`                                         | `deepseek.insufficient_balance` |
| HTTP 429                                                                                        | `DeepSeek rate limit reached. Try again later.`                                  | `deepseek.rate_limited`         |
| Timeout, network/transport failure, HTTP 5xx                                                    | `DeepSeek is temporarily unavailable. Try again later.`                          | `deepseek.unavailable`          |
| Malformed/incomplete/invalid/duplicate/empty response, JSON parse failure, other non-200 status | `DeepSeek returned an unexpected balance response.`                              | `deepseek.unexpected_response`  |

HTTP 402 produces a failed retrieval with the insufficient-balance message; a successful
HTTP 200 with `is_available: false` produces the loaded `Insufficient balance` pill and
`Sufficient for API calls: No` modal line.

### Tests and package guard

- `tests/contract/deepseek-adapter.test.ts` runs the shared adapter contract suite.
- `tests/unit/providers/deepseek/` covers strict validation, exact formatting, HTTP
  statuses, credential per-retrieval behavior, timeout including transports that ignore
  abort, caller abort, timer cleanup, no retries/cache, leak checks, pill lifecycle, modal
  behavior, and server/RPC integration.
- `scripts/check-package.ts` allows `src/providers/deepseek/**` plus
  `src/providers/index.ts` and this README, requires the adapter entry files, and rejects
  `tests/`, `specs/`, `scripts/`, `.specify/`, fixtures, and any other production adapter.

## Z.AI Coding Plan adapter (`src/providers/zai-coding-plan/`)

### Module layout

| File           | Responsibility                                                                                                                                                                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `constants.ts` | Provider ID, fixed quota endpoint/method, 10-second timeout, raw-key authorization and request headers, envelope field names and codes (200/1000/1113), entry type and window pairs, tier map, display labels/separators, safe failure messages/codes |
| `ports.ts`     | Narrow injected ports: `ZaiCodingPlanCredentialSource`, `ZaiCodingPlanFetch`, `ZaiCodingPlanClock`, `ZaiCodingPlanAdapterDependencies`                                                                                                                |
| `errors.ts`    | `ZaiCodingPlanFailureKind`, `createZaiCodingPlanFailure(kind)` (throws `ProviderAdapterError` with fixed message + code, no raw cause), `createAbortError()`                                                                                          |
| `usage.ts`     | Total untrusted-envelope decoder `decodeZaiCodingPlanUsage` → `{ kind: "usage" \| "failure" }` producing `ZaiCodingPlanUsage` / `ZaiCodingPlanWindowUsage`                                                                                            |
| `format.ts`    | Pure text formatting: `formatZaiCodingPlanPill`, `formatZaiCodingPlanTitle`, `formatZaiCodingPlanDetails`, relative/absolute UTC reset lines, thousands grouping without `Intl`                                                                       |
| `client.ts`    | `fetchZaiCodingPlanUsage` — fixed-endpoint GET, HTTP status + envelope-first classification, cancellation checks, JSON parsing via injected transport                                                                                                 |
| `adapter.ts`   | `ZaiCodingPlanUsageAdapter` — per-retrieval credential resolution, one clock read, whole-operation 10-second timeout/cancellation guard, formatted payload with optional `detailTitle`                                                                |
| `index.ts`     | Public entry: `ZAI_CODING_PLAN_PROVIDER_ID`, `ZAI_CODING_PLAN_USAGE_TIMEOUT_MS`, port types, `createZaiCodingPlanAdapter`                                                                                                                             |

The module imports only `src/core` and its own files; it never imports the OpenCode SDK,
GUI, server, or RPC, never reads `process.env`, and never logs.

### Behavior summary

- Identity: `providerID = "zai-coding-plan"` (personal GLM Coding Plan only; the
  pay-as-you-go `zai` provider and Team Plans never match).
- Request: `GET https://api.z.ai/api/monitor/usage/quota/limit` with
  `Authorization: <raw key>` (no Bearer), `Accept-Language: en-US,en`,
  `Content-Type: application/json`; fixed URL, no retries, no cache.
- Classification is envelope-first: success requires HTTP 200 with `success: true` and
  `code: 200`; envelope codes 1000/1113 and HTTP 401/403/429/5xx map to their safe
  failures; anything unrecognized is `unexpected_response`.
- Only `CREDIT_LIMIT` rows with the window pairs `{unit: 3, number: 5}` and
  `{unit: 6, number: 1}` are recognized; the 5-hour entry is mandatory, the weekly entry
  is optional but must be well-formed; recognized values are shown as reported.
- Output: pill `5h usage: <pct>%`, modal title `GLM Coding Plan [Tier]`, modal blocks
  with comma-grouped credits and `Resets in <d> <h> <m> (<UTC instant>)` lines; the
  payload carries the optional `detailTitle` consumed by the dialog.
- The clock port supplies the retrieval moment for relative countdowns; production
  injects `() => Date.now()`, tests freeze it.
- Package guard allows `src/providers/zai-coding-plan/**` (requires `index.ts` and
  `adapter.ts`).

## Add a provider

1. Create `src/providers/<provider-id>/` with a public `index.ts` that exports a
   `ProviderAdapter` factory from `src/core`. Its `providerID` must exactly match the
   active model's provider ID.
2. Keep all provider-specific data (endpoint URL, HTTP method/headers/status constants,
   timeout, response field names, regex patterns, display prefixes/labels/separators,
   symbols, and safe error messages/codes) in module-level constants, not inside function
   bodies.
3. Import only `src/core` and the provider's own files. Do not import the OpenCode SDK,
   GUI, server, RPC, or read `process.env`; inject credentials and HTTP transport through
   narrow ports at composition.
4. Return non-empty, display-ready `pillText` (one line) and `detailText` (line breaks
   preserved). Throw `ProviderAdapterError` with a safe user-facing message and optional
   stable code for expected failures; never log or attach credentials, headers, raw
   bodies, or transport/parse error text.
5. Honor the supplied `AbortSignal`, enforce any provider timeout over the whole
   retrieval (including injected credential/transport calls), and never start background
   timers, cache snapshots, or call the GUI.
6. Register the adapter in `src/providers/index.ts` through the production catalog
   factory, adding its dependency field to `ProductionAdapterDependencies` if needed. No
   GUI, RPC, server, or core changes are required beyond injecting dependencies at server
   composition.
7. Reuse `tests/contract/adapter-suite.ts` with deterministic provider fakes and add
   validation, formatting, failure, timeout, and security tests.
8. Update the package guard allowlist if the new provider module should ship, and update
   the READMEs in the same change.
