# Phase 1 Data Model: Z.AI Coding Plan Adapter

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Date**: 2026-12-14
**Related contract**: [contracts/zai-coding-plan-usage.md](./contracts/zai-coding-plan-usage.md)

## Ownership and boundaries

| Layer | Owns | Must not own |
|-------|------|--------------|
| `src/core` | Adapter contract, payload validation, status result decoding, state machine | Z.AI fields, HTTP, credentials, tier mapping, formatting |
| `src/providers/zai-coding-plan` | Envelope/entry validation, display normalization, HTTP call, envelope classification, timeout/cancellation, safe failure mapping | OpenCode SDK, `process.env`, GUI, RPC, server composition, persistent cache |
| `src/providers/index.ts` | Production catalog factory (two adapters) | Concrete OpenCode SDK calls or credentials |
| `src/server/credentials.ts` | Resolving the active credential from OpenCode provider/integration APIs (unchanged, reused) | Z.AI response parsing or formatting |
| `src/server/index.ts` | Injecting credentials, fetch, and clock for both adapters | Z.AI parsing/formatting |
| `src/server/status-service.ts` | Including the validated `detailTitle` in loaded results | Z.AI-specific logic |
| `src/rpc.ts` | Declaring the optional `detailTitle` in the output schema | Any new RPC method or Z.AI fields beyond the schema |
| `src/gui/dialog.tsx` | Preferring the payload title in loaded/stale dialogs | Z.AI-specific parsing or credential access |

## Z.AI wire response (untrusted input)

```ts
interface ZaiCodingPlanQuotaResponse {
  readonly success?: unknown
  readonly code?: unknown
  readonly msg?: unknown
  readonly data?: unknown
}
```

The body crosses the network boundary as `unknown`. Expected live shape (verified
2026-12-14):

```json
{
  "code": 200, "msg": "Operation successful", "success": true,
  "data": {
    "level": "lite",
    "limits": [
      {"type": "CREDIT_LIMIT", "unit": 3, "number": 5, "usage": 2000, "currentValue": 98,
       "remaining": 1901, "percentage": 4, "nextResetTime": 1797276894641},
      {"type": "CREDIT_LIMIT", "unit": 6, "number": 1, "usage": 10000, "currentValue": 1757,
       "remaining": 8242, "percentage": 17, "nextResetTime": 1797695716983}
    ]
  }
}
```

### Envelope rules

| Element | Rule |
|---------|------|
| HTTP status | 200 required for data; 401/403 → credential rejected; 429 → rate limited; 5xx → unavailable; other → unexpected. |
| `success` | Must be exactly `true` for success. |
| `code` | Must be exactly `200` for success. Inside a failed envelope: `1000` → credential rejected, `1113` → plan-less key, any other value → unexpected. |
| `msg` | Never read for display; never surfaced (may be non-English). |

### Data rules

| Wire field | Type | Rule |
|------------|------|------|
| `data` | object | Required plain object for a successful envelope. |
| `data.level` | string | Optional; must be a string when present; raw value preserved for the tier map (`lite`/`pro`/`max` recognized; anything else or absent → generic title). |
| `data.limits` | array | Required; non-empty. |
| `limits[].type` | string | Row recognized only when exactly `"CREDIT_LIMIT"`; other rows (including legacy `TOKENS_LIMIT`/`TIME_LIMIT` and future kinds) are ignored. |
| `limits[].unit` + `limits[].number` | number | The pair selects the window: `{3, 5}` → 5-hour, `{6, 1}` → weekly. Any other pair makes the row unrecognized (ignored). |
| `limits[].usage` | number | Window credit allowance. Required finite number ≥ 0; displayed as reported. |
| `limits[].currentValue` | number | Used credits. Required finite number ≥ 0; displayed as reported (used > allowance is displayed, not failed). |
| `limits[].remaining` | number | Unused credits. Required finite number ≥ 0; displayed as reported. |
| `limits[].percentage` | number | Used share. Required finite number ≥ 0; may exceed 100 (displayed as reported); may be fractional (displayed as-is, e.g. `4.5%`). |
| `limits[].nextResetTime` | number | Reset instant, epoch milliseconds. Optional: Z.AI omits it until the window's first usage request (no reset scheduled) — absence decodes to `nextResetAt: undefined` and the block renders without a reset line; when present, it must be a finite number ≥ 0 (anything else fails the decode). Used only for reset-line formatting. (Amended 2026-12-29; verified live — research.md D4 addendum.) |

Validation rules:

- Envelope checked before data (D3 of [research.md](./research.md)); any envelope
  failure never reaches entry validation.
- Exactly one recognized 5-hour entry is mandatory; a missing, duplicated, or malformed
  5-hour entry fails the whole retrieval.
- A recognized weekly entry must be well-formed; a damaged weekly entry (any required
  field missing, non-numeric, or negative; duplicated weekly entry) fails the whole
  retrieval (clarification 1) — it is never silently dropped.
- Values outside logical ranges are displayed as reported; only negative or non-numeric
  values fail (clarification 2).
- Unknown extra fields on the envelope, `data`, or entries are ignored.
- JSON parse failure of a 200 body is an unexpected-response failure.

## Validated domain model

```ts
interface ZaiCodingPlanWindowUsage {
  readonly allowanceCredits: number
  readonly usedCredits: number
  readonly remainingCredits: number
  readonly usedPercentage: number
  readonly nextResetAt: number | undefined // epoch milliseconds; undefined when the wire omits nextResetTime (no reset scheduled)
}

interface ZaiCodingPlanUsage {
  readonly tier: string | undefined // raw `data.level`; undefined when absent
  readonly fiveHourWindow: ZaiCodingPlanWindowUsage
  readonly weeklyWindow: ZaiCodingPlanWindowUsage | undefined
}
```

Invariants:

- `fiveHourWindow` always present; `weeklyWindow` present only when reported.
- Wire names map to domain names (`usage` → `allowanceCredits`, `currentValue` →
  `usedCredits`, `nextResetTime` → `nextResetAt`; absence of `nextResetTime` maps to
  `nextResetAt: undefined` — no reset scheduled); numeric values are otherwise
  untouched (no rounding, scaling, or derivation).

## Display model

### Payload (foundation contract, extended)

```ts
interface ProviderStatusPayload {
  readonly pillText: string
  readonly detailText: string
  readonly detailTitle?: string // optional; same validation rules as pillText
}
```

### Projection functions (pure; clock value passed in)

- **Pill**: `5h usage: <usedPercentage>%` — percentage converted as reported
  (`4` → `4%`, `4.5` → `4.5%`).
- **Title** (`detailTitle`): tier map `lite→Lite`, `pro→Pro`, `max→Max`; unrecognized or
  absent tier → `GLM Coding Plan`. Examples: `GLM Coding Plan Lite`, `GLM Coding Plan`.
- **Details**: the 5-hour block is mandatory; the weekly block follows only when
  reported; blocks are separated by exactly one blank line; no trailing newline:

  ```text
  5-hour window
  Used: <used> / <allowance> credits (<percentage>%)
  Resets in <relative> (<YYYY-MM-DD HH:mm> UTC)

  Weekly window
  Used: <used> / <allowance> credits (<percentage>%)
  Resets in <relative> (<YYYY-MM-DD HH:mm> UTC)
  ```

- **Credit figures**: integer part grouped with commas every three digits (`2000` →
  `2,000`, `10000` → `10,000`, `1234567` → `1,234,567`); a fractional part is preserved
  as reported (`2000.5` → `2,000.5`). No `Intl`, no rounding, no padding.
- **Reset line**: `residual = nextResetAt − now`.
  - `residual ≥ 60 000 ms` → `Resets in <relative> (<instant> UTC)` where `<relative>`
    is `<d>d <h>h <m>m` with zero-valued leading units omitted (`2h 15m`, `45m`,
    `3d 5h 18m`), computed by floor division from the same `now` for both blocks.
  - `residual < 60 000 ms` or `residual ≤ 0` (elapsed) → `Resets: <instant> UTC`
    (absolute only).
  - `<instant>` is `<nextResetAt>` formatted as `YYYY-MM-DD HH:mm` in UTC with zero
    padding, computed via `Date` UTC getters — no `Intl`, no local timezone
    participation.

Example (values illustrative, `now` at retrieval):

```text
5-hour window
Used: 98 / 2,000 credits (4%)
Resets in 2h 15m (2026-12-14 19:34 UTC)

Weekly window
Used: 1,757 / 10,000 credits (17%)
Resets in 3d 5h 18m (2026-12-19 15:55 UTC)
```

## `detailTitle` pipeline

| Stage | Behavior |
|-------|----------|
| Adapter | Sets `detailTitle` on every loaded payload (always present for this provider). |
| `validateProviderStatusPayload` | Accepts when absent; when present must be a non-empty, line-break-free string; invalid → payload invalid. |
| `StatusService` / `ProviderStatusResult` | Loaded result carries the validated title when present. |
| `StatusRpc` output schema | Optional `detailTitle` property (`minLength: 1`); `required` unchanged. |
| `applyFetchSuccess` / `applyFetchFailure` | `loaded` copies the title; failure converts `loaded`/`stale` to `stale` preserving the title; other states unaffected. |
| Dialog | `loaded` and `stale` render `state.detailTitle` when present, else the existing `dialog.loaded.title` / `dialog.stale.title` copy; `failed` title unchanged. |

## Credential model (server-side only)

```ts
interface ZaiCodingPlanCredentialSource {
  resolveApiKey(signal: AbortSignal): Promise<string | undefined>
}
```

Production resolution (existing resolver, unchanged):

```text
active providerID = "zai-coding-plan"
  -> ctx.provider.get({ providerID: "zai-coding-plan" })
  -> Provider.Info.integrationID (observed: "zai-coding-plan")
  -> ctx.integration.connection.active(integrationID)
  -> ctx.integration.connection.resolve(connection)
  -> Credential.Value (accept type "key" with non-empty key)
```

Rules (identical to DeepSeek's model): resolved on every retrieval; never cached,
persisted, or sent to the GUI; non-abort lookup failures resolve to `undefined` →
missing-key failure; caller cancellation rejects as abort; the adapter's 10-second guard
bounds the lookup.

## Clock model

```ts
type ZaiCodingPlanClock = () => number // epoch milliseconds
```

Read once per retrieval before formatting; production injects `() => Date.now()`;
tests inject fixed values. Used exclusively for relative reset-time computation.

## Failure model

```ts
interface ErrorDetail {
  readonly message: string
  readonly code?: string
}
```

| Condition | Resulting state (foundation) | Exact safe message | Code |
|-----------|------------------------------|--------------------|------|
| No usable active credential | first failure `failed`; later `stale` | `Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_missing` |
| Envelope key rejection (code 1000 or other key-rejection indication) inside HTTP 200; HTTP 401/403 | `failed` / `stale` | `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_rejected` |
| Envelope code 1113 (key without a personal GLM Coding Plan) | `failed` / `stale` | `The API key is not associated with a GLM Coding Plan.` | `zai-coding-plan.no_plan` |
| HTTP 429 | `failed` / `stale` | `Z.AI rate limit reached. Try again later.` | `zai-coding-plan.rate_limited` |
| 10-second timeout, network/transport failure, HTTP 5xx | `failed` / `stale` | `Z.AI is temporarily unavailable. Try again later.` | `zai-coding-plan.unavailable` |
| Malformed/incomplete/unrecognized response, unknown envelope failure, JSON parse failure, other HTTP status | `failed` / `stale` | `Z.AI returned an unexpected usage response.` | `zai-coding-plan.unexpected_response` |
| Caller abort | not a user-visible state change | rejection with abort error | none |

Rules: expected failures throw `ProviderAdapterError` and are mapped by the foundation
`StatusService`; no key, header, raw body, provider `msg`, or transport text appears in
any error, log, or payload.

## State and lifecycle

No new controller states or transitions; the foundation behavior applies to the
`zai-coding-plan` target:

| From | Event | To | Notes |
|------|-------|----|-------|
| hidden | Select a model with `providerID: "zai-coding-plan"` | retrieving | Catalog lists `zai-coding-plan`; retrieval starts |
| retrieving | Valid response | loaded | Pill, title, and details from the usage snapshot; `lastSuccessAt` set |
| retrieving | Expected failure | failed | Pill `Failed to get data!`; modal shows the safe message |
| loaded | Refresh succeeds | loaded | Pill/title/details replaced; last success time replaced |
| loaded | Refresh fails | stale | Last successful title + breakdown retained; error reason stored |
| failed / stale | Retry succeeds | loaded | Error/stale cleared; fresh data shown |
| any | Target/session/model changes or provider is not `zai-coding-plan` | hidden / new target | Old controller aborted and disposed; no retained usage |

Nothing about the Z.AI Coding Plan usage or credential is persisted in `Store.global`,
`Store.session`, or plugin storage.

## Production catalog and RPC projection

- Production catalog: two adapters — `deepseek` (unchanged) and `zai-coding-plan`
  (new), created at plugin setup with server-injected dependencies.
- `listProviders` RPC output: `{ providerIDs: ["deepseek", "zai-coding-plan"] }`.
- `fetchStatus` RPC output schema gains the optional `detailTitle` property; no new RPC
  method. Unknown providers return `unsupported`; the GUI hides the pill and makes no
  Z.AI request (including for the pay-as-you-go `zai` provider).
