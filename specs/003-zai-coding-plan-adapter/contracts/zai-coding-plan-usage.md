# Contract: Z.AI Coding Plan Usage Adapter

**Feature**: [spec.md](../spec.md)
**Plan**: [plan.md](../plan.md)
**Data model**: [data-model.md](../data-model.md)
**Status**: Draft for implementation

This is the authoritative contract for the built-in adapter module
`src/providers/zai-coding-plan/` and the one foundation contract extension it requires.
Everything not stated here is governed by the existing foundation behavior.

## 1. Identity and registration

- Public entry: `src/providers/zai-coding-plan/index.ts` exports
  `ZAI_CODING_PLAN_PROVIDER_ID = "zai-coding-plan"`,
  `ZAI_CODING_PLAN_USAGE_TIMEOUT_MS = 10_000`, the port types, and
  `createZaiCodingPlanAdapter(dependencies): ProviderAdapter`.
- The adapter activates only for an active model whose provider ID is exactly
  `zai-coding-plan` (official Z.AI Coding Plan provider, personal GLM Coding Plan
  subscriptions). Other provider IDs — including Z.AI's pay-as-you-go `zai`, proxies, or
  custom endpoints — never match and never trigger a request.
- Registration: `ProductionAdapterDependencies` gains a `zaiCodingPlan` field;
  `createProductionAdapters` returns the DeepSeek adapter and this one. The production
  catalog is `["deepseek", "zai-coding-plan"]`.
- `scripts/check-package.ts` ships `src/providers/zai-coding-plan/**` (requires
  `index.ts` and `adapter.ts`) and continues to exclude tests, fixtures, specs, scripts,
  and `.specify/`.

## 2. Ports (injected at composition, owned by the module)

```ts
interface ZaiCodingPlanCredentialSource {
  /** Resolves the active API key for one retrieval; undefined when none is usable. */
  resolveApiKey(signal: AbortSignal): Promise<string | undefined>
}

interface ZaiCodingPlanFetchOptions {
  readonly method: "GET"
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
}

interface ZaiCodingPlanFetchResponse {
  readonly status: number
  json(): Promise<unknown>
}

type ZaiCodingPlanFetch = (url: string, init: ZaiCodingPlanFetchOptions) => Promise<ZaiCodingPlanFetchResponse>

type ZaiCodingPlanClock = () => number // epoch milliseconds, read once per retrieval

interface ZaiCodingPlanAdapterDependencies {
  readonly credentials: ZaiCodingPlanCredentialSource
  readonly fetch: ZaiCodingPlanFetch
  readonly clock: ZaiCodingPlanClock
}
```

Rules: the module imports only `src/core` and its own files; it never imports the OpenCode
SDK, GUI, server, RPC, or reads `process.env`; it never logs and never persists anything.

## 3. HTTP request

Per retrieval, before any request, the adapter resolves the credential fresh (FR-013) and
reads the clock once. Request:

```text
GET https://api.z.ai/api/monitor/usage/quota/limit
Authorization: <apiKey>            # raw key, no Bearer prefix
Accept-Language: en-US,en
Content-Type: application/json
```

- The URL is fixed; provider `settings.baseURL`, proxies, and alternate monitor paths are
  ignored.
- No retries, no persistent or cross-request cache.
- The whole operation — credential resolution, HTTP, JSON parse, validation, formatting —
  is bounded by `ZAI_CODING_PLAN_USAGE_TIMEOUT_MS = 10_000`: a request-scoped
  `AbortController` is linked to the caller signal, a timer races the retrieval, and the
  timer/listener are cleared in `finally`. A transport that ignores abort still cannot
  keep the pill retrieving past 10 seconds.
- Caller cancellation rejects with an abort error and never becomes a user-visible
  failure. Timeout, transport failure, and HTTP 5xx map to the unavailable failure.

## 4. Response classification (envelope-first)

1. HTTP status: `401`/`403` → `credential_rejected`; `429` → `rate_limited`; `5xx` →
   `unavailable`; any other non-200 → `unexpected_response`.
2. HTTP 200 body must parse as JSON; a parse failure → `unexpected_response`.
3. Envelope: `success === true` and `code === 200` required for success.
   - `success !== true` (or absent) with `code === 1000` → `credential_rejected`.
   - with `code === 1113` → `no_plan`.
   - with any other code, or an unrecognizable envelope → `unexpected_response`.
4. Only then is `data` validated per [data-model.md](../data-model.md); any validation
   failure → `unexpected_response`.

The provider-supplied `msg` is never read into results, messages, or logs.

## 5. Validation summary

- `data` is a plain object; `data.level`, when present, is a string (raw tier preserved);
  `data.limits` is a non-empty array.
- A limit row is recognized only when it is a plain object with `type === "CREDIT_LIMIT"`
  and the exact window pair `{unit: 3, number: 5}` (5-hour) or `{unit: 6, number: 1}`
  (weekly). Other rows are ignored.
- Recognized rows must be unique per window; `usage`, `currentValue`, `remaining`, and
  `percentage` must be a finite number ≥ 0. `nextResetTime` is optional: absent means no
  reset is scheduled (the window's first usage request has not happened yet); when
  present, it must be a finite number ≥ 0.
- The 5-hour window is mandatory; the weekly window is optional. A damaged recognized
  weekly entry fails the whole retrieval (never silently dropped). Values outside logical
  ranges (percentage > 100, used > allowance) are displayed as reported.

## 6. Output contract

A successful retrieval returns `{ pillText, detailText, detailTitle }`:

- **pillText**: `5h usage: <usedPercentage>%` — the 5-hour window's reported percentage,
  as reported (integers unchanged, fractions kept, e.g. `5h usage: 4%`, `5h usage: 4.5%`).
- **detailTitle**: the tier-derived subscription name — `GLM Coding Plan Lite`,
  `GLM Coding Plan Pro`, `GLM Coding Plan Max`; unrecognized or absent tier →
  `GLM Coding Plan`.
- **detailText**: the mandatory 5-hour block, then the weekly block when reported,
  separated by exactly one blank line, no trailing newline:

  ```text
  5-hour window
  Used: <used> / <allowance> credits (<percentage>%)
  Resets in <relative> (<YYYY-MM-DD HH:mm> UTC)

  Weekly window
  Used: <used> / <allowance> credits (<percentage>%)
  Resets in <relative> (<YYYY-MM-DD HH:mm> UTC)
  ```

- Credit figures are integer-grouped with commas (`2,000`, `10,000`, `1,234,567`);
  fractional parts preserved as reported; `Intl` is not used.
- Relative reset time: days/hours/minutes by floor division from the retrieval-time clock
  reading, zero leading units omitted (`2h 15m`, `45m`, `3d 5h 18m`). Remaining time below
  one minute or already elapsed renders `Resets: <YYYY-MM-DD HH:mm> UTC` without a
  relative part. Absolute instants are UTC (`Date` UTC getters), zero-padded,
  locale-independent.
- Both blocks use the same clock reading; the countdown does not tick between refreshes.
- The `Resets` line renders only when the provider reports a reset instant
  (`nextResetTime` present); with no reset scheduled (before the window's first usage
  request), the block ends after the `Used` line.

## 7. Failure contract

| Condition | Message | Code |
|-----------|---------|------|
| No usable credential | `Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_missing` |
| Envelope key rejection (code 1000 / other key-rejection indication) or HTTP 401/403 | `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_rejected` |
| Envelope code 1113 | `The API key is not associated with a GLM Coding Plan.` | `zai-coding-plan.no_plan` |
| HTTP 429 | `Z.AI rate limit reached. Try again later.` | `zai-coding-plan.rate_limited` |
| Timeout, transport failure, HTTP 5xx | `Z.AI is temporarily unavailable. Try again later.` | `zai-coding-plan.unavailable` |
| Malformed/unrecognized response, unknown envelope failure, JSON parse failure, other HTTP status | `Z.AI returned an unexpected usage response.` | `zai-coding-plan.unexpected_response` |

Failures throw `ProviderAdapterError` with the fixed message and stable code, no raw
cause. Foundation mapping applies unchanged: first-retrieval failure → pill
`Failed to get data!`; later failures keep the last successful title and breakdown as
`stale`; recovery clears stale.

## 8. Foundation contract extension: `detailTitle`

One optional field added along the existing payload path; behavior for adapters that
omit it is unchanged:

| Site | Change |
|------|--------|
| `ProviderStatusPayload` | `detailTitle?: string`. |
| `validateProviderStatusPayload` | When present: non-empty, line-break-free string (same rules as `pillText`); invalid → payload invalid. Absence preserved (`exactOptionalPropertyTypes`-safe). |
| `ProviderStatusResult` (`loaded`) + decoder | Optional field carried and validated; invalid titles rejected at decode. |
| `StatusService` | Loaded results include the validated title when present. |
| `StatusRpc.fetchStatus` output schema | Optional `detailTitle: { type: "string", minLength: 1 }` (`additionalProperties: false` requires declaring it). |
| `SubscriptionState` (`loaded`/`stale`) + transitions | Success copies the title; failure preserves it into stale. |
| `subscription-controller` | Forwards the field into `applyFetchSuccess`. |
| `DetailsDialog` | `loaded`/`stale` titles render `state.detailTitle` when present, else the existing copy keys; `failed` title and all other fixed strings unchanged. |

## 9. Unchanged foundation behavior

Target isolation, pill states (`Retrieving data...`, `Failed to get data!`), stale
presentation with error reason and last-successful-update note, refresh scheduling and
settings, focus behavior, RPC method set (no new methods), hidden pill and zero requests
for non-Z.AI-Coding-Plan providers, and the existing DeepSeek adapter are all unchanged.

## 10. Contract suite expectations

`tests/contract/zai-coding-plan-adapter.test.ts` runs the shared adapter contract suite
with deterministic doubles and must verify, at minimum: provider identity matching,
payload validity (including `detailTitle`), expected-failure mapping to safe messages,
cancellation propagation, per-retrieval credential resolution, the 10-second bound, and
the absence of key/header/raw-body/`msg` leakage in every user-visible output.
