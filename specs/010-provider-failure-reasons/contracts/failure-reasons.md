# Contract: Provider Failure Reasons

**Branch**: `010-provider-failure-reasons` | **Date**: 2026-12-18 | **Spec**: [spec.md](../spec.md)

The user-facing contract this feature extends: the failure reasons a provider adapter
may report for a retrieval, each as an exact safe message plus a stable
`<providerID>.<kind>` code, surfaced through `ErrorDetail { message, code }` in the
details dialog and documented in the README failure tables. This file mirrors
[frozen-contracts.md §3](../../008-codebase-review-hardening/contracts/frozen-contracts.md),
which the implementation amends in the same change (spec FR-015); the contract tests
(`tests/contract/`) enforce every string and code below byte-for-byte.

## 1. Invariants (unchanged by this feature)

- Only validated integers are ever interpolated into a message: HTTP status (integer
  100–599, RFC 9110 §15) and envelope code (integer 0–999999). A missing, non-numeric,
  fractional, negative, or out-of-range value falls back to the frozen structural
  message of the same provider — the value never appears in any form.
- No message contains credentials, authorization headers, raw response bodies, the
  provider's `msg` field, stack traces, or any provider-supplied text.
- Pill labels and states are reason-independent: `Failed to get data!`, failed/stale
  transitions, and the last-successful note behave exactly as today.
- Timeout, network failure, and HTTP 5xx still map to `unavailable`; 401/403 to the
  credential-rejected message; 429 to rate-limited; DeepSeek 402 to insufficient
  balance; Z.AI envelope `1000`/`1113` to key-rejected / plan-less-key. All these
  messages and codes are byte-identical to the current release.
- The structural-anomaly texts stay verbatim: `Z.AI returned an unexpected usage
  response.`, `<displayName> returned an unexpected balance response.`, `DeepSeek
  returned an unexpected balance response.` (codes `*.unexpected_response`).
- Existing codes are never renamed or removed; new suffixes are added only.

## 2. New reasons by provider

Applicability per spec: envelope code — Z.AI + Moonshot only (DeepSeek documents none);
non-JSON + unexpected status — all providers. `{N}` is the validated value.

### zai-coding-plan

| Cause | Message | Code |
|-------|---------|------|
| Envelope error code inside HTTP 200 (validated number ≠ success `200`, ≠ `1000`, ≠ `1113`) | `Z.AI reported error code N for the usage request.` | `zai-coding-plan.provider_error_code` |
| HTTP 200 body fails JSON parsing (incl. empty/whitespace/HTML/text) | `Z.AI returned a response that was not valid JSON.` | `zai-coding-plan.invalid_json` |
| HTTP status outside {200, 401, 403, 429, 500–599} but within 100–599 | `Z.AI returned unexpected HTTP status N.` | `zai-coding-plan.unexpected_status` |
| Envelope code missing / non-numeric / fractional / negative / out of range, or success code `200` in a failed envelope, or any shape violation | `Z.AI returned an unexpected usage response.` *(frozen)* | `zai-coding-plan.unexpected_response` |

### moonshotai / moonshotai-cn

| Cause | Message | Code |
|-------|---------|------|
| Envelope code inside HTTP 200 (validated number ≠ `0`) | `Moonshot AI reported error code N for the balance request.` / `Moonshot AI (China) reported error code N for the balance request.` | `moonshotai.provider_error_code` / `moonshotai-cn.provider_error_code` |
| HTTP 200 body fails JSON parsing | `Moonshot AI returned a response that was not valid JSON.` / `Moonshot AI (China) returned a response that was not valid JSON.` | `moonshotai.invalid_json` / `moonshotai-cn.invalid_json` |
| HTTP status outside {200, 401, 403, 429, 500–599} but within 100–599 | `Moonshot AI returned unexpected HTTP status N.` / `Moonshot AI (China) returned unexpected HTTP status N.` | `moonshotai.unexpected_status` / `moonshotai-cn.unexpected_status` |
| Code missing / non-numeric / out of range, or code `0` with unusable figures, or any shape violation | `<displayName> returned an unexpected balance response.` *(frozen)* | `moonshotai[-cn].unexpected_response` |

### deepseek

| Cause | Message | Code |
|-------|---------|------|
| HTTP 200 body fails JSON parsing | `DeepSeek returned a response that was not valid JSON.` | `deepseek.invalid_json` |
| HTTP status outside {200, 401, 402, 403, 429, 500–599} but within 100–599 | `DeepSeek returned unexpected HTTP status N.` | `deepseek.unexpected_status` |
| Any shape violation of the documented balance body | `DeepSeek returned an unexpected balance response.` *(frozen)* | `deepseek.unexpected_response` |

## 3. Classification precedence (per retrieval)

1. Transport failure, timeout, cancellation handling — unchanged (frozen contracts §5).
2. Recognized statuses map to their dedicated reasons first (401/403 → credential
   rejected, 402 → DeepSeek insufficient balance, 429 → rate limited, 5xx →
   unavailable).
3. Any other status in 100–599 → `unexpected_status` with the number; a status outside
   100–599 falls back to the frozen structural message.
4. On the success status, JSON parse failure → `invalid_json` (before any content
   validation).
5. Valid JSON: Z.AI and Moonshot classify the envelope first — dedicated codes keep
   precedence (`1000`/`1113`; success codes `200`/`0` are never rendered as error
   codes); a validated non-success code → `provider_error_code` with the number,
   taking precedence over structural anomalies.
6. Any remaining content violation → frozen structural message.

## 4. Enforcement

- `tests/contract/adapter-suite.ts`: generic suite asserts, for every documented reason
  pair the harness supplies, the exact message, the exact code, and the absence of the
  harness secret.
- Per-provider contract files + unit suites: end-to-end cases for each cause, both
  validation fallbacks, precedence cases (dedicated codes, success codes, 5xx/402), and
  byte-identity of all frozen texts.
- `bun run verify` (typecheck, Biome, dependency-cruiser, Vitest, Psychoscript emit)
  must pass; spec 008 FR-008's zero-gap coverage rule extends to the new reasons.
