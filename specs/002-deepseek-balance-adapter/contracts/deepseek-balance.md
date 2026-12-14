# Contract: DeepSeek Balance Adapter

**Version**: 1
**Feature**: [spec.md](../spec.md)
**Plan**: [plan.md](../plan.md)
**Data model**: [data-model.md](../data-model.md)
**Foundation contracts**: [provider-adapter.md](../../001-provider-limits-pill/contracts/provider-adapter.md),
[status-rpc.md](../../001-provider-limits-pill/contracts/status-rpc.md),
[ui-state.md](../../001-provider-limits-pill/contracts/ui-state.md)

This contract adds the built-in `deepseek` provider adapter. It does not change the
foundation adapter interface, RPC wire contract, pill/dialog state machine, or settings.

## Provider identity and registration

- The adapter's `providerID` is exactly `deepseek`. Other provider IDs, including
  providers that serve DeepSeek models under another ID, are not matched.
- The production catalog registers exactly one built-in adapter for `deepseek`.
- Adding the adapter requires no GUI, RPC, or core changes.

## Credential source (server-internal port)

```ts
interface DeepSeekCredentialSource {
  /**
   * Resolves the active API key for the official DeepSeek provider.
   * Returns undefined when no usable API-key credential is active.
   */
  resolveApiKey(signal: AbortSignal): Promise<string | undefined>
}
```

Resolution rules:

1. Resolve the active connection for the official DeepSeek provider's integration
   (`Provider.Info.integrationID` from OpenCode's provider record; the observed
   integration for the official provider is `deepseek`).
2. Resolve that connection to its credential, honoring both a stored key connection and
   an environment-backed connection when it is active.
3. Accept only a key credential with a non-empty key. Missing provider/integration,
   missing active connection, unresolved credential, non-key credential, or lookup
   failure resolves to `undefined`.
4. Resolve on every retrieval; never cache, persist, copy into plugin settings, or pass
   the key to the GUI. Caller cancellation rejects with an abort error.
5. The provider module depends only on this narrow port. The server composition root
   adapts OpenCode's provider/integration APIs to it and injects it.

## HTTP request

- Method and URL: `GET https://api.deepseek.com/user/balance`.
- Headers: `Authorization: Bearer <apiKey>` and `Accept: application/json`.
- The endpoint is fixed to the official DeepSeek balance service. Provider
  `settings.baseURL`, custom endpoints, and proxies configured for chat are not used for
  balance retrieval.
- No retries inside the adapter; refresh scheduling remains owned by the GUI controller.
- No persistent or cross-request cache.
- Each retrieval honors the caller's `AbortSignal` and completes or fails within 10
  seconds. The timeout covers the whole retrieval, including credential resolution,
  network transfer, and response parsing. A timed-out or unreachable request rejects as
  temporarily unavailable; a caller abort rejects with an abort error and is never shown
  as a user failure.
- The HTTP transport is injected at composition. Tests use a deterministic fake; the
  production composition injects the runtime's standard `fetch`.

## Successful response

DeepSeek returns JSON with:

```json
{
  "is_available": true,
  "balance_infos": [
    {
      "currency": "USD",
      "total_balance": "110.00",
      "granted_balance": "10.00",
      "topped_up_balance": "100.00"
    }
  ]
}
```

Validation (all failures become the unexpected-response failure):

- top-level value is a plain object;
- `is_available` is a boolean;
- `balance_infos` is a non-empty array;
- every entry is a plain object with `currency`, `total_balance`,
  `granted_balance`, and `topped_up_balance`;
- `currency` is a string matching exactly three uppercase ASCII letters (`^[A-Z]{3}$`);
- each balance is a non-negative decimal string matching `^\d+(?:\.\d+)?$`
  (no sign, whitespace, exponent, leading/trailing garbage, or numeric JSON value);
- currency codes are unique within one response;
- entry order is preserved as returned; unknown extra properties are ignored;
- amounts are kept as the exact reported strings; they are never parsed, summed,
  rounded, padded, normalized, or recalculated.

## Display formatting

The adapter returns the foundation `ProviderStatusPayload` (`pillText` and `detailText`).

### Pill

- When `is_available` is `true`: each entry's `total_balance` formatted by currency and
  joined in response order by ` · ` (space, U+00B7 middle dot, space).
- When `is_available` is `false`: exactly `Insufficient balance` (a loaded payload, not a
  failure).
- Currency formatting: `USD` → `$<amount>`, `CNY` → `¥<amount>`, any other valid
  three-letter code → `<CODE> <amount>`.
- Examples: `$110.00`, `¥50.00`, `¥50.00 · $110.00`, `EUR 12.00`.
- Pill text is always a single line.

### Details

Each currency entry renders as a block in response order:

```text
<CURRENCY>
Total balance: <formatted total_balance>
Granted balance: <formatted granted_balance>
Topped-up balance: <formatted topped_up_balance>
```

Blocks are separated by exactly one blank line. After one blank line following the last
block, the modal text ends with exactly one line:

```text
Sufficient for API calls: Yes
```

or

```text
Sufficient for API calls: No
```

The final line reflects `is_available` exactly, never a comparison of the amounts. The
text has no trailing newline. The existing modal title `Subscription status` and other
existing labels remain unchanged.

Example for one sufficient USD entry:

```text
USD
Total balance: $110.00
Granted balance: $10.00
Topped-up balance: $100.00

Sufficient for API calls: Yes
```

Example for CNY followed by USD:

```text
CNY
Total balance: ¥50.00
Granted balance: ¥0.00
Topped-up balance: ¥50.00

USD
Total balance: $110.00
Granted balance: $10.00
Topped-up balance: $100.00

Sufficient for API calls: Yes
```

## Failure mapping

Expected failures throw `ProviderAdapterError` with the exact safe message below and an
optional stable code. The status service maps them to `ErrorDetail`; existing failed and
stale behavior applies unchanged.

| Condition | Message | Suggested code |
|-----------|---------|----------------|
| No usable active DeepSeek API key | `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.` | `deepseek.credential_missing` |
| HTTP 401 or 403 | `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.` | `deepseek.credential_rejected` |
| HTTP 402 | `DeepSeek reports insufficient balance.` | `deepseek.insufficient_balance` |
| HTTP 429 | `DeepSeek rate limit reached. Try again later.` | `deepseek.rate_limited` |
| Timeout after 10 s, network/transport failure, or HTTP 5xx | `DeepSeek is temporarily unavailable. Try again later.` | `deepseek.unavailable` |
| Malformed/incomplete JSON, invalid shape/amount/currency, duplicate currency, empty list, or any other HTTP status (including 200 with invalid JSON) | `DeepSeek returned an unexpected balance response.` | `deepseek.unexpected_response` |

Rules:

- Caller cancellation rejects with an abort error and is not converted into a user
  failure.
- Error messages, error details, pill text, modal text, and diagnostics never contain
  the API key, authorization header, raw DeepSeek response body, or stack traces from
  transport/parsing. Do not attach raw provider errors as user-visible text or log them.
- HTTP 402 uses the failed-state message above; a successful 200 response with
  `is_available: false` uses the loaded-state `Insufficient balance` display.

## Existing behavior that remains unchanged

- `ProviderAdapter.fetchStatus(input)` signature and return type.
- `StatusService` validation, generic fallback, cancellation propagation, and RPC schema.
- `ProviderStatusResult` and `ErrorDetail` DTOs.
- Pill/dialog states, titles, labels, focus behavior, refresh scheduling, stale behavior,
  settings, and native lifecycle.
- Unknown providers stay hidden and cause no DeepSeek retrieval.
- `scripts/check-package.ts` must allow the built-in `src/providers/deepseek/` module in
  the tarball while continuing to reject tests, fixtures, and non-production adapters.

## Adapter contract suite

The DeepSeek adapter MUST pass the foundation contract suite with provider-specific
doubles:

1. Returns non-empty single-line pill text and non-empty detail text for a valid
   simulated response.
2. Reports a `ProviderAdapterError` for an expected failure.
3. Honors `AbortSignal` and rejects an in-flight slow retrieval with an abort error.
4. Does not leak the secret or raw response in an error message.
5. Is deterministic for identical inputs and doubles.
