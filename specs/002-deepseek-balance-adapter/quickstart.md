# Quickstart: DeepSeek Balance Adapter

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Contracts**: [deepseek-balance.md](./contracts/deepseek-balance.md)
**Data model**: [data-model.md](./data-model.md)

This is a validation guide, not an implementation. Run it after the implementation tasks
are complete.

## Prerequisites

- Node.js >= 22.12 and Bun 1.4.5 (local development versions).
- OpenCode Desktop 2.5.1 for manual verification only.
- No real DeepSeek credential or network access is required for the automated suite.
- For the optional live validation, an official DeepSeek provider connected in OpenCode
  (via `/connect` stored key or an active `DEEPSEEK_API_KEY` environment connection).

## 1. Automated verification

```bash
bun install
bun run verify
bun run pack:check
```

Expected:

- typecheck, Biome, and dependency-cruiser pass with no forbidden imports (provider code
  imports only `src/core` and its own module files);
- all existing foundation tests pass unchanged plus the new DeepSeek validation,
  formatting, credential, failure, timeout, cancellation, server composition, and
  production-catalog tests;
- the GUI bundle builds as `dist/gui-experimental.cjs`;
- the packed tarball contains `src/providers/deepseek/**` and still contains no
  `tests/`, `specs/`, `scripts/`, fixture files, or non-production adapters.

The adapter contract suite MUST also pass for the DeepSeek adapter with simulated
transport/credential doubles.

## 2. Simulated validation matrix

The automated tests use an injected fake transport and credential source; no real
network or credentials are involved. They cover the following expected outcomes:

### Pill and modal (successful responses)

| Fixture | Expected pill | Expected details |
|---------|---------------|------------------|
| USD `"110.00"` total, granted `"10.00"`, topped-up `"100.00"`, available | `$110.00` | `USD` block with formatted amounts, blank line, `Sufficient for API calls: Yes` |
| CNY `"50.00"`, available | `¥50.00` | `CNY` block with `¥50.00` values, `Sufficient for API calls: Yes` |
| CNY `"50.00"` then USD `"110.00"`, available | `¥50.00 · $110.00` | CNY block, blank line, USD block in response order, blank line, `Sufficient for API calls: Yes` |
| EUR `"12.00"`, available | `EUR 12.00` | `EUR` block with `EUR 12.00` values, `Sufficient for API calls: Yes` |
| Available with total `"0.00"` | `$0.00` (or matching currency) | Values as reported; `Sufficient for API calls: Yes` |
| Not available with positive total | `Insufficient balance` (loaded state) | Reported balances; `Sufficient for API calls: No`; pill remains openable |
| Amount with more than two decimals or trailing zeros | Exact reported total with currency prefix | Exact reported strings, no rounding/reformatting |
| Total differs from granted + topped-up | Reported total | All three values as reported; no recalculation |

### Failures and security

| Condition | Expected safe message in failed/stale modal |
|-----------|---------------------------------------------|
| No active DeepSeek credential | `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.` |
| HTTP 401 or 403 | `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.` |
| HTTP 402 | `DeepSeek reports insufficient balance.` |
| HTTP 429 | `DeepSeek rate limit reached. Try again later.` |
| 10-second timeout, network failure, or HTTP 5xx | `DeepSeek is temporarily unavailable. Try again later.` |
| Malformed/incomplete response, invalid amount/currency, duplicate currency, empty list, other HTTP status | `DeepSeek returned an unexpected balance response.` |

Also verify automatically:

- first-retrieval failure shows `Failed to get data!`; later failure keeps the last
  successful balance and shows the safe error in the stale modal;
- recovery clears stale and replaces the balance;
- caller abort cancels the request and does not show a user failure;
- a request that hangs is terminated at 10 seconds even if the transport ignores abort;
- credential resolution runs per retrieval and uses a changed/removed key on the next
  retrieval;
- no API key, authorization header, raw response body, or transport error text appears in
  the pill, modal, RPC result, errors, or console output;
- non-DeepSeek providers (including providers serving models named DeepSeek) show no pill
  and trigger zero DeepSeek requests.

## 3. Optional live validation in OpenCode Desktop

Only run this if you already have an official DeepSeek provider connection configured.
Do not paste secrets into logs, issues, or chat.

1. Build the production GUI if needed:

   ```bash
   bun run build
   ```

2. Confirm the official `deepseek` provider is connected in OpenCode (stored key via
   `/connect`, or an active `DEEPSEEK_API_KEY` environment connection).
3. Load the plugin package in OpenCode Desktop (for local testing use a local plugin
   entry pointing at this repository; the production package entry is the server in
   `src/server/index.ts` and GUI bundle `dist/gui-experimental.cjs`).
4. Select a model whose provider is the official DeepSeek provider (`deepseek`).
5. Verify:
   - the pill passes through `Retrieving data...` and then shows the currency-formatted
     total balance(s) reported by DeepSeek;
   - clicking the pill opens the modal titled `Subscription status` with the per-currency
     `Total balance:`, `Granted balance:`, `Topped-up balance:` lines and the
     `Sufficient for API calls: Yes/No` line;
   - the modal has no percentage, reset/renewal date, token quota, concurrency limit,
     history, or top-up action;
   - switching to a model from any non-DeepSeek provider hides the pill;
   - waiting for a refresh updates the displayed balance;
   - the plugin logs and UI contain no API key, authorization header, or raw JSON body.
6. Optional live failure checks (only if safe for your account):
   - temporarily disable network access or block `api.deepseek.com` and wait for the next
     refresh: the last balance stays visible in the stale state with
     `DeepSeek is temporarily unavailable. Try again later.`;
   - restore connectivity and confirm stale clears on the next successful refresh;
   - if you can safely switch to an invalid/revoked key, verify the 401/403 message and
     reconnect afterward. Do not print or copy the key into logs.

## 4. Regression checks

- Run the existing foundation quickstart checks for pill/dialog states, focus, settings,
  refresh intervals, and lifecycle; no behavior should change for non-DeepSeek providers.
- `bun run fixtures:build` must still generate the non-production fixture package with
  the existing test adapter.
- `bun run pack:check` must confirm the DeepSeek module is included and fixtures/tests
  remain excluded.

## 5. Troubleshooting

| Symptom | Check |
|---------|-------|
| Pill hidden on a DeepSeek model | Confirm the selected model's provider ID is exactly `deepseek`; check `listProviders` includes `deepseek`; the plugin server must be loaded. |
| Missing-key message | Confirm OpenCode has an active DeepSeek connection (stored key or active `DEEPSEEK_API_KEY`); reconnect the DeepSeek provider. |
| Unexpected-response message | Confirm the response is JSON matching the documented `is_available` / `balance_infos` shape; check the adapter validation tests. |
| Temporarily unavailable | Check network access to `https://api.deepseek.com/user/balance`; requests time out after 10 seconds. |
| Credential change not reflected | The next retrieval must resolve the active credential again; check the resolver tests/composition. |
| Pack check fails | Verify the allowlist permits `src/providers/deepseek/**` and rejects `tests/**` and non-production adapters. |

## 6. Validation record

Recorded 2026-12-14 on macOS with Node.js 26.15.0 and Bun 1.4.5.

### Automated gates

| Command | Result |
|---------|--------|
| `bun run verify` | PASS — typecheck, Biome (74 files), dependency-cruiser (35 modules, 0 violations), Vitest 29 files / 236 tests, GUI build `dist/gui-experimental.cjs` (12.15 kB) |
| `bun run pack:check` | PASS — 38 files, built-in DeepSeek adapter included, no fixture or unexpected production adapters |
| `bun run fixtures:build` | PASS — generated `tests/fixtures/plugin` with the production GUI bundle |

### Automated coverage

- Strict response validation for valid/malformed shapes, missing fields, invalid or
  duplicate currencies, malformed/negative amounts, exact decimal preservation, order,
  mismatched totals, and `is_available` behavior.
- Exact pill and modal text for USD, CNY, multiple currencies, fallback currency codes,
  insufficient loaded state, stale content, reactive modal updates, and failed modals.
- Per-retrieval active credential resolution through OpenCode provider/integration
  connection APIs, stored and env-resolved key behaviors, credential changes/removal,
  non-key/missing/failed lookups, and cancellation.
- Fixed official endpoint request/headers, 401/403/402/429/5xx/other statuses, network and
  JSON failures, 10-second timeout including transports that ignore abort, caller abort
  propagation, timer cleanup, no retry/cache, and no secret/header/raw-body/log leaks.
- Production catalog registration (`deepseek` only), RPC `listProviders`/`fetchStatus`
  integration, hidden non-DeepSeek providers with zero DeepSeek requests, and unchanged
  foundation tests.

### Optional live validation

Skipped: no live DeepSeek credential was exposed to the automated test environment; the
test suite uses deterministic credential and transport doubles. No API key was written to
the repository, commands, or logs. Live validation remains available for a configured
DeepSeek provider using the steps in §3.
