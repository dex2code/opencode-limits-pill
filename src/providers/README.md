# Providers

Provider adapters are the only place that knows a provider's subscription or balance
shape. They normalize provider-specific data into display-ready `pillText` and
`detailText` through the core `ProviderAdapter` contract. The production catalog in
`src/providers/index.ts` currently registers four built-in adapters: DeepSeek
(`deepseek`), Z.AI Coding Plan (`zai-coding-plan`), and the two Moonshot AI instances
(`moonshotai` global, `moonshotai-cn` China). The test-only fixture adapter lives under
`tests/fixtures/` and is never published.

## Production catalog

- `createProductionAdapters(dependencies)` builds the production adapter list.
- `ProductionAdapterDependencies` currently has four fields: `deepseek` (credential source
  - HTTP transport), `zaiCodingPlan` (credential source + HTTP transport + clock),
    `moonshotAi` and `moonshotAiCn` (platform + credential source + HTTP transport each),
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

## Moonshot Balance Adapters (`src/providers/moonshot/`)

One shared module instantiated twice — once per platform. Platform variation lives
entirely in a `MoonshotPlatform` constant; only `src/providers/index.ts` and
`src/server/index.ts` know that there are two instances.

### Module layout

| File           | Responsibility                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `constants.ts` | Both `MoonshotPlatform` configs (`MOONSHOT_AI_GLOBAL`, `MOONSHOT_AI_CN`), 10-second timeout, HTTP method/headers/status map, wire field names, display labels/separators, insufficient pill copy, safe failure message templates and `<providerID>.<kind>` code suffixes |
| `ports.ts`     | Narrow injected ports: `MoonshotPlatform`, `MoonshotCredentialSource`, `MoonshotFetch` request/response shapes, `MoonshotAdapterDependencies`                                                                                                                            |
| `errors.ts`    | `createMoonshotFailure(platform, kind)` (`ProviderAdapterError` with the platform's fixed message and stable code, no raw cause), `createAbortError()`                                                                                                                   |
| `balance.ts`   | Strict untrusted-envelope decoder `decodeMoonshotBalance` → `MoonshotBalance` (three finite JSON-number figures carried as reported)                                                                                                                                     |
| `round.ts`     | `roundToHundredths` — exact-decimal arithmetic rounding to hundredths (halves away from zero on the reported decimal) → `MoonshotRoundedAmount` (`display` + `isPositive`)                                                                                               |
| `format.ts`    | Pure text formatting: `formatMoonshotAmount`, `formatMoonshotPill`, `formatMoonshotDetails` over the rounded figures; the rounded-value sufficiency check is the only derivation                                                                                         |
| `client.ts`    | `fetchMoonshotBalance` — platform's fixed-endpoint GET, Bearer authorization, HTTP status classification, cancellation checks, JSON parsing/validation                                                                                                                   |
| `adapter.ts`   | `MoonshotBalanceAdapter` — per-retrieval credential resolution, whole-operation 10-second timeout/cancellation guard, formatted payload                                                                                                                                  |
| `index.ts`     | Public entry: `MOONSHOT_AI_GLOBAL`, `MOONSHOT_AI_CN`, `MOONSHOT_BALANCE_TIMEOUT_MS`, port types, `createMoonshotBalanceAdapter(platform, dependencies)`                                                                                                                  |

The module imports only `src/core` and its own files; it never imports the OpenCode SDK,
GUI, server, or RPC, never reads `process.env`, and never logs.

### Identity, instances, and platform isolation

- Instances: `providerID = "moonshotai"` (global platform, USD/$) and `providerID =
  "moonshotai-cn"` (China platform, CNY/¥). Only these exact IDs activate an adapter; the
  Kimi For Coding subscription providers (`kimi-code-plan-global`, `kimi-code-plan-cn`)
  and every other ID never match.
- Platform isolation is structural: each instance receives only its own platform's
  credential source, balance URL, currency, and messages. A global key is never sent to
  the China endpoint or vice versa; a mismatched key is rejected by the receiving service
  (HTTP 401) with that platform's key-rejected message.
- The two providers both declare the `MOONSHOT_API_KEY` environment variable in the
  OpenCode catalog; environment-backed and stored-key connections are resolved per
  provider through the same chain as DeepSeek.

### Balance request and response

- Request: `GET <platform balanceUrl>` with `Authorization: Bearer <apiKey>` and
  `Accept: application/json`. Provider `settings.baseURL` overrides, custom endpoints,
  and proxies are ignored.
- The key is resolved on every retrieval, never cached or persisted, and used only in the
  outgoing authorization header.
- Strict validation of the untrusted JSON body: plain object; `code` exactly the number
  `0`; plain-object `data`; `available_balance`, `voucher_balance`, and `cash_balance`
  each present, JSON numbers, and finite (any sign valid; string figures fail);
  `scode`, `status`, and unknown fields ignored. Values are carried exactly as reported —
  no totals are recomputed; rounding happens only when amounts are rendered for display.
- A hard 10-second timeout bounds the whole retrieval (credential resolution, HTTP,
  parsing, validation) even if the transport ignores abort; caller cancellation rejects
  with an `AbortError` and is never a visible failure. No retries, no cache.

### Display

- Pill (the displayed available balance is above zero): `<symbol><available>` rounded to
  two decimals by arithmetic rounding (halves away from zero on the reported decimal) and
  rendered with exactly two fractional digits — `$49.59` (global) / `¥49.59` (China).
  No `Intl`, no grouping, no exponent notation.
- Pill (the displayed available balance is `0.00`): exactly `Insufficient balance` — a
  loaded payload, never a failure; the pill stays openable. The verdict uses the same
  rounded figure the user sees (a reported `0.004` displays `$0.00` and is insufficient;
  `0.006` displays `$0.01` and is sufficient).
- Details: the currency code heading (`USD`/`CNY`), the labelled available/voucher/cash
  lines rounded the same way (negative cash renders `-$2.50`; a negative amount that
  rounds to zero renders `0.00` without a minus), one blank line, and exactly one final
  `Sufficient for API calls: Yes|No` line derived from the rounded available balance. No
  trailing newline; no `detailTitle` (the generic modal titles stay).

```text
USD
Available balance: $49.59
Voucher balance: $46.59
Cash balance: $3.00

Sufficient for API calls: Yes
```

### Failure mapping

| Condition                                                | Message (per platform display name)                               | Code suffix                           |
| -------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------- |
| Missing/empty/unresolvable key, key lookup failure       | `Moonshot AI [ (China)] API key is not configured. Connect …`     | `moonshotai[-cn].credential_missing`  |
| HTTP 401/403 (incl. cross-platform key mismatch)         | `Moonshot AI [ (China)] rejected the API key. Reconnect …`        | `moonshotai[-cn].credential_rejected` |
| HTTP 429                                                 | `Moonshot AI [ (China)] rate limit reached. Try again later.`     | `moonshotai[-cn].rate_limited`        |
| 10-second timeout, transport failure, HTTP 5xx           | `Moonshot AI [ (China)] is temporarily unavailable. …`            | `moonshotai[-cn].unavailable`         |
| Malformed envelope/figures, parse failure, other non-200 | `Moonshot AI [ (China)] returned an unexpected balance response.` | `moonshotai[-cn].unexpected_response` |

Errors never attach raw causes, credentials, headers, response bodies, or
transport/parse text, and nothing is logged.

### Tests and package guard

- `tests/contract/moonshot-adapter.test.ts` runs the shared adapter contract suite twice
  (once per platform instance).
- `tests/unit/providers/moonshot/` covers strict validation, exact per-platform display,
  HTTP classification, the 10-second timeout (including transports that ignore abort),
  caller abort, timer cleanup, per-retrieval credential resolution and changes, platform
  isolation, no retries/cache, leak checks, and server/RPC status integration.
- `scripts/check-package.ts` allows `src/providers/moonshot/**` (requires `index.ts` and
  `adapter.ts`) and rejects `tests/`, `specs/`, `scripts/`, `.specify/`, fixtures, and any
  other production adapter.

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
