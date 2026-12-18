# Data Model: Provider Failure Reasons

Feature: `/specs/010-provider-failure-reasons/spec.md` · Date: 2026-12-18

The feature adds no persistence and no runtime state. It extends the in-memory failure
vocabulary that flows from each provider adapter through `ProviderAdapterError` →
`toErrorDetail` (`ErrorDetail { message, code }`) → the details dialog. Defined here
because the exact texts, codes, ranges, and fallback rules are the feature's acceptance
surface (spec FR-001…FR-011).

## Entity: Failure Reason (vocabulary entry)

One provider-specific failure category: a fixed safe message and a stable
`<providerID>.<kind>` code. Each provider module owns its own set
(`constants.ts` + `errors.ts`); the dialog consumes message + code unchanged.

**New entries** (existing entries — `credential_missing`, `credential_rejected`,
`no_plan`, `insufficient_balance`, `rate_limited`, `unavailable`, `unexpected_response` —
are unchanged; `unexpected_response` remains the structural-anomaly reason):

| Provider | Kind | Message template | Code |
|----------|------|------------------|------|
| zai-coding-plan | `provider_error_code` | `Z.AI reported error code {N} for the usage request.` | `zai-coding-plan.provider_error_code` |
| zai-coding-plan | `invalid_json` | `Z.AI returned a response that was not valid JSON.` | `zai-coding-plan.invalid_json` |
| zai-coding-plan | `unexpected_status` | `Z.AI returned unexpected HTTP status {N}.` | `zai-coding-plan.unexpected_status` |
| moonshotai | `provider_error_code` | `Moonshot AI reported error code {N} for the balance request.` | `moonshotai.provider_error_code` |
| moonshotai | `invalid_json` | `Moonshot AI returned a response that was not valid JSON.` | `moonshotai.invalid_json` |
| moonshotai | `unexpected_status` | `Moonshot AI returned unexpected HTTP status {N}.` | `moonshotai.unexpected_status` |
| moonshotai-cn | `provider_error_code` | `Moonshot AI (China) reported error code {N} for the balance request.` | `moonshotai-cn.provider_error_code` |
| moonshotai-cn | `invalid_json` | `Moonshot AI (China) returned a response that was not valid JSON.` | `moonshotai-cn.invalid_json` |
| moonshotai-cn | `unexpected_status` | `Moonshot AI (China) returned unexpected HTTP status {N}.` | `moonshotai-cn.unexpected_status` |
| deepseek | `invalid_json` | `DeepSeek returned a response that was not valid JSON.` | `deepseek.invalid_json` |
| deepseek | `unexpected_status` | `DeepSeek returned unexpected HTTP status {N}.` | `deepseek.unexpected_status` |

Frozen structural texts (unchanged, FR-009): `Z.AI returned an unexpected usage
response.`, `<displayName> returned an unexpected balance response.`, `DeepSeek returned
an unexpected balance response.` — all still produced under `unexpected_response` codes.

**Validation rules** (from requirements):

- Messages are fixed safe English; `{N}` is the only interpolable content and must be a
  Validated Numeric Parameter (below). No credentials, headers, bodies, provider `msg`,
  or provider-supplied text (FR-011).
- Codes keep the `<providerID>.<kind>` shape; no existing code is renamed or removed
  (FR-010; frozen contracts §3).
- Pill labels/states do not depend on the reason; only the dialog's failure reason text
  and code change (FR-012).

**Relationships**: each entry is produced by exactly one classification outcome of its
provider (decode result or status mapping, below); consumed only via `ErrorDetail`.

## Entity: Validated Numeric Parameter

The only values a message template may interpolate, validated by two shared guards in
`src/core/errors.ts` (research §R1):

| Parameter | Guard | Accepted values | Fallback |
|-----------|-------|-----------------|----------|
| HTTP status | `isValidHttpStatus` (constant range 100–599, RFC 9110 §15) | integer, 100 ≤ N ≤ 599 | frozen structural reason (`unexpected_response`), never an interpolated value (FR-008) |
| Envelope code | `isValidEnvelopeCode` (constant range 0–999999) | integer, 0 ≤ N ≤ 999999 | frozen structural reason (`unexpected_response`), never an interpolated value (FR-005) |

**Validation rules**: integers only (`Number.isInteger`); booleans/strings/null/fractional
values fail both guards. The guards are pure, total functions with documented contracts;
both are used by all applicable providers (§R1: 3 and 2 real consumers).

**Relationships**: used by every new message template and enforced a second time inside
each provider's failure constructor (§R4), so an unvalidated value can never reach a
template even from a misclassified decode result.

## Entity: Z.AI decode result (`usage.ts`)

Discriminated result of `decodeZaiCodingPlanUsage` (extended, research §R3):

| Variant | Carries | Mapped to |
|---------|---------|-----------|
| `usage` | validated windows (unchanged) | success path |
| `failure` | `failure` kind + optional validated `code` | `createZaiCodingPlanFailure(kind, code?)` |

**Classification order** (state transitions; first match wins):

1. Payload not a plain object → structural (`unexpected_response`).
2. `code === 1000` → `credential_rejected` (unchanged); `code === 1113` → `no_plan`
   (unchanged) — numeric match only.
3. `code` is a Validated Numeric Parameter and ≠ success code `200` →
   `provider_error_code` carrying N (FR-001/FR-002).
4. `code === 200` with failed/missing `success` flag, or any structural violation
   (envelope fields, `data` shape, windows), or missing/non-numeric/out-of-range `code`
   → structural (FR-004 edge cases, FR-005 fallback).

**Validation rules**: unchanged window validation; the dedicated codes keep precedence
over everything after step 1, exactly as today.

## Entity: Moonshot decode result (`balance.ts`)

`decodeMoonshotBalance` changes from `MoonshotBalance | undefined` to a discriminated
result (research §R3):

| Variant | Carries | Mapped to |
|---------|---------|-----------|
| `balance` | the three figures, carried exactly (unchanged) | success path |
| `providerError` | Validated Numeric Parameter `code` ≠ `0` | platform's `provider_error_code` message (FR-003) |
| `malformed` | — | platform's frozen structural text (FR-004/FR-005/FR-009) |

**Classification order**: non-object payload or missing/non-numeric/out-of-range `code`
→ `malformed`; `code === 0` (success) with unusable figures → `malformed`; validated
`code` ≠ 0 → `providerError`; otherwise `balance`.

**Validation rules**: figure validation unchanged (finite numbers, any sign, unknown
fields including `scode`/`status` ignored).

## Entity: DeepSeek decode path

Unchanged (`balance.ts`): no envelope code is read — a body `code` field has no meaning
for the documented balance shape (spec FR-001 applicability: n/a). Only the client's
status fall-through and `response.json()` catch gain new reasons.

**Relationships**: shares only the two core guards with the other providers.

## Entity: Failure construction (`errors.ts` per provider)

`createZaiCodingPlanFailure(kind, code?)`, `createMoonshotFailure(platform, kind,
code?)`, `createDeepSeekFailure(kind, code?)` — existing kinds keep signatures and
messages; the new parameterized kinds take the validated integer.

**Validation rules**: the constructor re-checks the parameter with the core guard and
substitutes the frozen structural kind on failure (FR-005/FR-008 fallback, centralized —
research §R4). Message templates live only in `constants.ts`.

**Relationships**: the single producer of `ProviderAdapterError` per provider; adapters
and clients throw only through it.
