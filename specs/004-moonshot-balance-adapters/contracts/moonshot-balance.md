# Contract: Moonshot Balance Adapters

Feature: `/specs/004-moonshot-balance-adapters/spec.md` · Date: 2026-12-14

The adapter contract for both official Moonshot AI pay-as-you-go providers. This is the
normative interface between the provider module and the rest of the plugin; it extends
the patterns of `contracts/deepseek-balance.md` (feature 002) with platform
parameterization and JSON-number amounts. Normative display copy and validation rules
mirror [data-model.md](../data-model.md); behavior requirements trace to spec
FR-001–FR-020.

## 1. Identity

- Module: `src/providers/moonshot/` — one shared implementation, two instances.
- Instances: `providerID = "moonshotai"` (global platform) and `providerID =
  "moonshotai-cn"` (China platform), both registered in the production catalog
  (`src/providers/index.ts`), which grows to four adapters.
- Only these two exact provider IDs activate the adapters; the Kimi For Coding
  subscription providers (`kimi-code-plan-global`, `kimi-code-plan-cn`) and every other
  ID never match (FR-018).

## 2. Platform configuration

```text
MoonshotPlatform {
  providerID: string      // exact OpenCode provider identifier
  displayName: string     // "Moonshot AI" | "Moonshot AI (China)"
  balanceUrl: string      // fixed balance endpoint of the platform
  currencyCode: string    // "USD" | "CNY" — modal heading
  currencySymbol: string  // "$" | "¥" — amount prefix
}
```

Two exported constants (`MOONSHOT_AI_GLOBAL`, `MOONSHOT_AI_CN`) hold the values from
[data-model.md §1](../data-model.md#1-platform-configuration-constant-per-adapter-instance).
Provider settings, custom endpoints, and proxies are ignored: the fixed URL is used
unchanged.

## 3. Ports (injected, narrow)

```text
MoonshotCredentialSource {
  resolveApiKey(signal: AbortSignal): Promise<string | undefined>
}

MoonshotFetch {
  (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }): 
    Promise<{ status: number; json: () => Promise<unknown> }>
}

MoonshotAdapterDependencies {
  platform: MoonshotPlatform
  credentials: MoonshotCredentialSource
  fetch: MoonshotFetch
}
```

- The server composition (`src/server/index.ts`) binds each instance's credential source
  to `resolveOpenCodeApiKey(context, <providerID>, signal)` (existing resolver,
  unchanged) and injects `globalThis.fetch`. `ProductionAdapterDependencies` gains two
  flat fields: `moonshotAi`, `moonshotAiCn`.
- The module imports only `src/core` and its own files — never the OpenCode SDK, GUI,
  server, RPC, `process.env`; it never logs.

## 4. HTTP request (per retrieval)

| Property | Value |
|---|---|
| Method | `GET` |
| URL | instance's fixed `balanceUrl` |
| Authorization | `Bearer <active API key>` |
| Accept | `application/json` |
| Timeout | 10 000 ms over the whole operation (credential resolution + HTTP + parse + validation) |
| Cache/retry | none — one request per controller retrieval; cancellation honored |

The key is resolved fresh on every retrieval through the instance's credential source;
a missing, empty, or failed lookup is the `credential_missing` failure. Provider
baseURL overrides are never read.

## 5. Response validation (untrusted)

Strict, all-or-nothing; any violation maps to `unexpected_response`:

1. Parsed body is a plain object.
2. `code` is the number `0` (exactly; `0.0` parsed as `0` passes — it is the same
   number). Any other number or a missing/non-numeric `code` fails.
3. `data` is a plain object.
4. `data.available_balance`, `data.voucher_balance`, `data.cash_balance` are each
   present, `typeof "number"`, and finite. Any sign is valid; a string figure fails.
5. Unknown payload and `data` properties (including `scode`, `status`) are ignored.

Success produces `MoonshotBalance` with the three reported numbers carried unchanged.

## 6. Display contract

Number rendering: shortest exact round-trip decimal form (language default number
formatting), no `Intl`, no rounding, no grouping; `-` before the currency symbol for
negative values.

- **Pill** (`pillText`, single line, no line breaks):
  - `availableBalance > 0` → `<symbol><available>` (e.g. `$49.58894`, `¥49.58894`).
  - `availableBalance <= 0` → exactly `Insufficient balance` — a loaded payload, never
    a failure; the pill stays openable.
- **Details** (`detailText`, line breaks preserved) — exactly:
  `<currencyCode>` newline
  `Available balance: <symbol><available>` newline
  `Voucher balance: <symbol><voucher>` newline
  `Cash balance: <symbol><cash>` newline
  blank line
  `Sufficient for API calls: Yes|No` — `Yes` iff `availableBalance > 0`; no trailing
  newline.
- **`detailTitle`**: omitted (existing generic modal titles stay).

## 7. Failure contract

`ProviderAdapterError` (fixed message + stable code, never a raw cause):

| Code | Message (global / China) | Trigger |
|---|---|---|
| `moonshotai.credential_missing` / `moonshotai-cn.credential_missing` | `Moonshot AI [ (China)] API key is not configured. Connect the Moonshot AI [ (China)] provider in OpenCode.` | no resolvable key |
| `…credential_rejected` | `Moonshot AI [ (China)] rejected the API key. Reconnect the Moonshot AI [ (China)] provider in OpenCode.` | HTTP 401, 403 |
| `…rate_limited` | `Moonshot AI [ (China)] rate limit reached. Try again later.` | HTTP 429 |
| `…unavailable` | `Moonshot AI [ (China)] is temporarily unavailable. Try again later.` | timeout, transport failure, HTTP 5xx |
| `…unexpected_response` | `Moonshot AI [ (China)] returned an unexpected balance response.` | §5 violation, malformed JSON, other non-200 |

Caller cancellation rejects with an abort error and is never converted to a visible
failure. No pill, modal, error, or diagnostic output ever contains the key,
authorization header, raw body, or transport/parse text.

## 8. Registration and composition

- `src/providers/index.ts`: two catalog entries via the shared factory
  `createMoonshotBalanceAdapter(platform, dependencies)`; dependency fields
  `moonshotAi` / `moonshotAiCn` added to `ProductionAdapterDependencies`.
- `src/server/index.ts`: both instances bound to the existing credential resolver with
  their own provider IDs; `globalThis.fetch` injected. No clock port (no relative
  times).
- `scripts/check-package.ts`: allowlist gains `src/providers/moonshot/` prefix and
  requires its `index.ts` + `adapter.ts`; existing exclusions unchanged.
- READMEs (`README.md`, `README.ru.md`, `src/providers/README.md`) updated in the same
  change.

## 9. Contract suite

`tests/contract/moonshot-adapter.test.ts` runs `runAdapterContractSuite` twice — once
per platform instance — with deterministic doubles: a success harness (sufficient
balance), a failure harness (credential missing), and a slow harness (never settles;
timeout honored), asserting single-line pill text, `ProviderAdapterError` on expected
failure, abort handling, and secret non-leakage for each platform.

Unit suites (parameterized over both platforms) cover: §5 validation edge cases, §6
exact display output including the documented example figures, zero/negative
boundaries, cross-figure independence, §7 status mapping, per-retrieval credential
resolution and changes, request shape (URL/method/headers/Bearer), fixed-endpoint
behavior, 10-second timeout including transports that ignore abort, timer cleanup, no
cache/retries, and leakage checks; plus catalog/composition/guard updates for four
adapters.
