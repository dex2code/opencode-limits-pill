# Research: Provider Failure Reasons

Feature: `/specs/010-provider-failure-reasons/spec.md` · Date: 2026-12-18

All design questions from the plan workflow are resolved below; none remain open.
Primary sources: the current adapter implementations (`src/providers/*/client.ts`,
`usage.ts`, `balance.ts`, `errors.ts`, `constants.ts`), the frozen failure vocabulary
([specs/008 contracts §3](../008-codebase-review-hardening/contracts/frozen-contracts.md)),
the existing suites (`tests/unit/providers/*`, `tests/contract/`), RFC 9110 §15
(verified 2026-12-18), and the project's release history (`git log -- package.json`).

## R1: Where the new reasons live — per-provider vocabularies + two shared guards in core

**Decision**: add the three new reasons to each provider's existing failure vocabulary
(`constants.ts` messages/codes, `errors.ts` create-failure) and extract exactly two
pure integer-range validations into `src/core/errors.ts`:
`isValidHttpStatus` (integer 100–599) and `isValidEnvelopeCode` (integer 0–999999),
each with its accepted-range constant and contract doc.

**Rationale**: the failure kind → message/code mapping is already per provider and each
provider module owns its own safe vocabulary — extending it is the existing extension
point (Constitution III). The only logic that is genuinely identical across providers is
the numeric validation: the HTTP-status guard has three real consumers (all clients'
`mapFailureStatus`), the envelope-code guard two (Z.AI and Moonshot decoders).
Constitution III allows shared abstractions once a second real consumer with identical
semantics exists — both bars are met today, so this is not speculative generalization.
Placing them in `core/errors.ts` keeps them with the rest of the safe-failure machinery
(`ErrorDetail`, `ProviderAdapterError`, `GENERIC_FAILURE_MESSAGE`) and inside core's
import direction (providers → core, never the reverse; `depcruise` untouched).

**Alternatives considered**:
- A shared message-template catalog in core — rejected: providers share no message
  semantics (different display names, "usage request" vs "balance request"); a catalog
  would couple four adapters and fight Constitution III's consumer-ownership rule.
- Duplicating the two 3-line guards per provider — rejected: identical semantics in 3/2
  places is exactly the duplication the reuse principle exists to remove, and the
  fallback-on-invalid rule (FR-005/FR-008) must not drift per provider.
- A new `src/core/failure-params.ts` module — rejected for now (YAGNI): `errors.ts`
  already owns safe-failure concerns; a new module would fragment one capability.

## R2: Stable code suffixes

**Decision**: `provider_error_code`, `invalid_json`, `unexpected_status` — full codes
`zai-coding-plan.provider_error_code`, `zai-coding-plan.invalid_json`,
`zai-coding-plan.unexpected_status`; the same three under `moonshotai` and
`moonshotai-cn`; `deepseek.invalid_json`, `deepseek.unexpected_status` (no
`deepseek.provider_error_code` — DeepSeek documents no envelope code).

**Rationale**: fixed by spec Assumptions; consistent with the existing snake_case
suffix vocabulary (`credential_missing`, `unexpected_response`, …) and the
`<providerID>.<kind>` shape that `MOONSHOT_FAILURE_CODE_SUFFIXES` already builds from
the instance's provider ID. No existing code is renamed or removed (frozen contracts §3
treats the codes as a stable contract).

**Alternatives considered**: `provider_error`, `bad_json`, `http_status` — rejected:
less consistent with the established multi-word snake_case style (`unexpected_response`).

## R3: Decoder contract changes — how the envelope code reaches the client

**Decision**:
- **Z.AI** (`usage.ts`): `ZaiCodingPlanDecodeResult` gains an optional validated code on
  the failure variant (`{ kind: "failure", failure, code?: number }`). Classification
  order stays: plain-record check (structural) → code `1000` → `credentialRejected`,
  code `1113` → `noPlan` (both unchanged, numeric `===` match) → validated code ≠
  success code `200` → `providerErrorCode` carrying the number → success-code path and
  every structural violation → `unexpectedResponse` (frozen text), including
  missing/non-numeric/out-of-range codes.
- **Moonshot** (`balance.ts`): `decodeMoonshotBalance` returns a discriminated result —
  `{ kind: "balance", balance }` / `{ kind: "providerError", code }` (validated numeric
  `code` ≠ 0) / `{ kind: "malformed" }` (everything else: missing/non-numeric code,
  `code === 0` with unusable figures, non-object payload). The client maps
  `providerError` → the platform's code-bearing message, `malformed` → the frozen text.
- **DeepSeek**: `balance.ts` unchanged — its documented shape has no envelope code; a
  body `code` field is not read (spec FR-001/Edge Cases).

**Rationale**: the decoders already own classification (Z.AI returns failure kinds;
Moonshot returns `undefined` for any violation). Keeping classification in the decoder
preserves the module boundaries — clients only translate a classified result into a safe
error. The Moonshot change from `MoonshotBalance | undefined` to a result union is the
minimal way to carry the code without re-parsing in the client; it is a private-to-module
contract (one consumer: `client.ts`) plus its unit tests.

**Alternatives considered**:
- Re-reading the envelope code in `client.ts` after a `undefined` decode — rejected:
  spreads untrusted-payload handling across two modules and duplicates validation.
- Making Z.AI's failure variant always carry `code` — rejected: only the new kind needs
  it; optional field keeps the other call sites and tests unchanged.

## R4: Parameterized failure construction with centralized fallback

**Decision**: each provider's `createXFailure` gains an optional validated-integer
parameter for the new kinds (e.g. `createZaiCodingPlanFailure(kind, code?)`); the new
message entries become templates (`providerErrorCode: (n) => \`… error code ${n} …\``)
alongside the existing fixed strings (and Moonshot's existing `displayName` functions).
The constructor validates the parameter with the core guard and falls back to the frozen
structural kind when the guard fails — one enforcement point per provider for FR-005/
FR-008's "never interpolate an unvalidated value".

**Rationale**: keeps every call site simple (`throw createXFailure("unexpectedStatus",
status)`) and makes the safety rule (spec FR-011, FR-005, FR-008) structural rather than
a convention callers must remember. The existing kinds keep their exact signatures and
messages, so all current call sites and frozen texts are untouched.

**Alternatives considered**: validating at each call site — rejected: scattered and easy
to miss in the next adapter; building messages at throw sites with template literals —
rejected: bypasses the single source of the frozen texts.

## R5: HTTP-status validation range and client mapping

**Decision**: an interpolable status is an integer in 100–599 (core guard). In each
`mapFailureStatus`, the current fall-through
`throw createXFailure("unexpectedResponse")` becomes: valid status →
`unexpectedStatus` with the number; invalid → the frozen structural kind. Recognized
sets unchanged: `{200, 401, 403, 429, 500–599}` (Z.AI, Moonshot) and additionally
`{402}` (DeepSeek). The `response.json()` catch in each client maps to `invalidJson`.

**Rationale**: RFC 9110 §15 defines status codes as three-digit integers with the five
classes 1xx–5xx ([RFC 9110, §15](https://www.rfc-editor.org/rfc/rfc9110.html#section-15)
— verified 2026-12-18); values outside 100–599 cannot be legitimate statuses, so the
safe fallback applies (spec FR-008). 5xx stays `unavailable` (frozen contracts §5);
401/403/429/402 keep their dedicated messages (FR-013).

**Alternatives considered**: interpolating any numeric status (e.g. a CDN's `999`) —
rejected: the spec's hard constraint limits interpolation to validated values, and
out-of-range numbers are more likely intermediary garbage than provider truth.

## R6: Envelope-code accepted range

**Decision**: integers 0–999999 inclusive (core guard constant). Every documented and
observed code sits well inside: Z.AI `200`/`1000`/`1113`, Moonshot `0` + arbitrary
non-zero codes; negative, fractional, non-integer, string, boolean, null, or larger
values fall back to the frozen structural text (spec FR-005).

**Rationale**: the spec fixes this range in Assumptions; it bounds interpolable content
while never rejecting a plausible provider code. Combined with §R3/R4, the fallback is
byte-identical to today's structural text.

**Alternatives considered**: wider bounds (e.g. full safe-integer range) — rejected:
`Z.AI reported error code 9007199254740991` is noise, not diagnosis; per-provider ranges
— rejected: no provider distinguishes semantics at this scale, and one range keeps the
guard shared (§R1).

## R7: Contract-test strategy — generic suite asserts the documented reasons

**Decision**: extend `AdapterContractHarness` with the provider's documented failure
reasons (expected message + code pairs, including the three new kinds where applicable
and both validation fallbacks). The generic `adapter-suite.ts` asserts for each pair
that the adapter fails with exactly that message and code and that the secret never
appears; the three per-provider contract files supply their provider's pairs and keep
their end-to-end cases. Unit status tables gain the new mappings
(e.g. DeepSeek `400/404/408/201` rows move from `unexpectedResponse` to
`unexpectedStatus` with the new message/code; the invalid-JSON case moves to
`invalidJson`; the malformed-data case stays `unexpectedResponse`).

**Rationale**: FR-014 requires exact-text coverage for every documented reason per
provider; putting the generic assertion in the shared suite means every future adapter
family inherits it, mirroring how the suite already enforces the secret invariant for
all families. This keeps "exact texts" as contract-level coverage (frozen contracts §3)
rather than duplicating every string per test file.

**Alternatives considered**: asserting exact texts only in unit client tests — rejected:
the contract layer is where frozen texts are enforced today; harness without expected
pairs — rejected: the suite could then only assert "some failure", not the contract.

## R8: Documentation amendments in the same change (FR-015)

**Decision**: update exactly these, keeping one canonical wording per message:
- `README.md` + `README.ru.md` per-provider failure tables: the "unexpected response"
  rows shrink to structural anomalies ("malformed/unrecognized structure") and new rows
  appear for the envelope code (Z.AI, Moonshot), non-JSON body, and unexpected HTTP
  status with their codes. Parse-failure wording moves from the frozen row to the
  non-JSON row (README.md ≈ lines 90/163/221; README.ru.md ≈ 93/169/227).
- `specs/003` spec: FR-019 and the edge case "payload reports a failure code that is
  neither key-rejection nor plan-less-key" are superseded for validated numeric codes
  (they now produce the code-bearing message); the frozen structural text stays
  authoritative for non-numeric/absent/out-of-range codes and shape violations.
- `specs/004` spec: FR-008/FR-015 catch-all wording split accordingly (envelope code vs
  non-JSON vs status vs structural).
- `specs/002` spec: FR-015 and the modal failure rows split (non-JSON, status,
  structural; no envelope reason).
- `specs/008` `frozen-contracts.md` §3: the per-provider kind lists gain the new
  suffixes, keeping the section authoritative.
- `README.md` "Verification state": a `010` entry describing the split (project
  convention from 007/008/009).

**Rationale**: Constitution IV makes stale docs defects; frozen contracts §3 declares
the README tables and contract tests the authoritative documentation of this vocabulary,
so they must change together with the behavior (spec FR-015).

**Alternatives considered**: rewriting historical spec acceptance scenarios wholesale —
rejected: they describe past features; amendments add the split where the catch-all is
named, keeping history readable (same approach 009 used for its retarget note).

## R9: Package version — 0.8.0

**Decision**: bump `package.json` version 0.7.0 → **0.8.0** in this feature and record
it in the README "Verification state" entry.

**Rationale**: release history shows every shipped feature bumped the MINOR version
(0.1.0 → … → 0.7.0; bumps accompany 001–007 features, 008 → refactor, 009 → 0.7.0).
This feature adds user-visible behavior (new messages/codes) on the same supported host
target (Desktop 2.6.3), which is new functionality → MINOR. Unlike the 009 line split,
there is no pinned-fallback concern: `opencode2 plugin update` moving 0.7.0 users to
0.8.0 is the desired outcome, and 0.8.0's statement keeps naming Desktop 2.6.3.

**Alternatives considered**: 0.7.1 — rejected: patch releases in this project have meant
no user-visible change, and a re-published 0.7.x would silently supersede the pinned-line
semantics 0.7.0 established for Desktop 2.6.3 without adding value. No bump — rejected:
breaks the established release convention and SC-style traceability of "what shipped".

## R10: Open questions

**Decision**: none — the spec was written with exact texts, code suffixes, ranges, and
precedence settled (spec Assumptions; §R2, §R5, §R6), and no NEEDS CLARIFICATION items
exist in the plan workflow.

**Rationale**: the applicability matrix, safety constraints, frozen texts, and rollout
order were fixed by the feature description and spec; every remaining choice had an
existing codebase pattern to follow (§R1–§R4, §R7–§R9).

**Alternatives considered**: —.
