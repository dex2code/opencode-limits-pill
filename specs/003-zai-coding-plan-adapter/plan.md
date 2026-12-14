# Implementation Plan: Z.AI Coding Plan Adapter

**Branch**: `003-zai-coding-plan-adapter` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-zai-coding-plan-adapter/spec.md`

## Summary

Add the second built-in production provider adapter for the official Z.AI Coding Plan
provider (`providerID: "zai-coding-plan"`, personal GLM Coding Plan subscriptions). The
adapter retrieves the account's quota windows from Z.AI's quota service
(`GET https://api.z.ai/api/monitor/usage/quota/limit`, authorization header with the raw
key, no `Bearer` prefix) using the Z.AI Coding Plan credential already active in OpenCode,
validates the undocumented response envelope strictly, and returns normalized pill and
modal text through the existing `ProviderAdapter` contract.

The pill shows the 5-hour window's reported used percentage as `5h usage: <N>%`. The modal
title shows the subscription name derived from the plan tier (`GLM Coding Plan
Lite|Pro|Max`; unknown/missing tier → `GLM Coding Plan`), which requires extending the
existing status payload with an optional `detailTitle` along the whole payload path
(core validation, server status service, RPC schema, state machine, controller, dialog
title). The modal body shows one mandatory `5-hour window` block and one optional
`Weekly window` block with used/allowance credits, used percentage, and the reset time as
a relative countdown plus an absolute UTC instant. Z.AI signals key rejection and
plan-less keys inside successful HTTP responses via a payload envelope, so outcome
classification is envelope-first. Missing, rejected, plan-less, rate-limited, unavailable,
timed-out, and malformed conditions map to fixed safe messages; the API key, headers, raw
bodies, and provider-supplied descriptions never reach the GUI or logs.

The production catalog registers the adapter. The server composition reuses the existing
`resolveOpenCodeApiKey` resolver for the `zai-coding-plan` provider and injects the
credential source, HTTP transport, and clock into the adapter.

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict mode, `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`); Node.js >= 22.12; Bun 1.4.5 (package manager/scripts);
OpenCode Desktop 2.5.1.

**Primary Dependencies**: Existing `@opencode/plugin` 2.5.1 (server plugin context's
`provider.get` and `integration.connection.active/resolve` APIs via the existing
`resolveOpenCodeApiKey` resolver; RPC; no new SDK APIs). Native `fetch` is injected at
server composition; no new runtime dependency. Existing `effect` 4.1.0 and `solid-js`
1.9.21 remain app-provided peers. Existing dev tooling: Vitest 5.1.2, jsdom 31.3.0,
`@solidjs/testing-library` 0.8.10, Biome 2.6.11, dependency-cruiser 18.9.1, Vite 7.3.8,
`vite-plugin-solid` 2.11.17.

**Storage**: None new. Credentials are never persisted by the plugin, copied into plugin
settings, or sent to the GUI. Usage snapshots are not cached persistently or shared across
targets. Existing `Store.global` refresh settings are unchanged.

**Testing**: Vitest unit/contract tests with deterministic fake `fetch`, fake
`ZaiCodingPlanCredentialSource`, and an injected fake clock (relative reset times);
fake timers for the 10-second timeout; the existing adapter contract suite; server
composition tests; dependency-cruiser boundary checks; existing core/GUI tests extended
for the `detailTitle` contract; `bun run pack:check`.

**Target Platform**: OpenCode Desktop 2.5.1 on macOS, Linux, and Windows; server plugin
runtime with native `fetch`; GUI bundle rebuilt because the dialog title logic changes.
GUI SDK remains experimental and pinned via `@opencode/plugin@2.5.1`; retest on upgrades.

**Project Type**: Single npm package; OpenCode Desktop plugin with server and GUI parts
(no TUI part). This feature adds a provider module, extends the status payload contract
with an optional title field along its existing path, and updates composition, tests,
package guard, and documentation.

**Performance Goals**: Each retrieval completes or fails within 10 seconds (whole
operation including credential resolution, HTTP, parse, and validation), so the pill
leaves `Retrieving data...` within 11 seconds of retrieval start (SC-008). One quota
request per controller retrieval; no internal retry loop or cache. Existing refresh
schedule (default 180 seconds, 30–3600 configurable) is unchanged; relative reset times
update at refresh cadence, not live.

**Constraints**: Only `providerID` exactly `zai-coding-plan` activates the adapter; the
official quota endpoint is fixed; provider settings, custom endpoints, and proxies are
ignored. Credentials come only from OpenCode's active Z.AI Coding Plan provider
connection, resolved per retrieval; the authorization header carries the raw key without
a `Bearer` prefix. Response classification is envelope-first (`success` + `code` inside
HTTP 200); payload failure codes other than key rejection (1000) and plan-less key (1113)
map to the unexpected-response failure. Validation is strict: exactly one recognized
5-hour credit entry with all required numeric fields; a damaged weekly entry fails the
whole response; values outside logical ranges (percentage > 100, used > allowance) are
displayed as reported; negative or non-numeric values fail. Failure messages are fixed
safe English strings; keys, headers, raw bodies, and provider-supplied descriptions never
appear in output, errors, or logs. Formatting is locale-independent without `Intl`.

**Scale/Scope**: One built-in production adapter (`zai-coding-plan`); one fixed GET
endpoint; one adapter instance per plugin setup; one retrieval per active target refresh;
at most two display windows per response. One optional field added to the existing
payload pipeline. No new screens, RPC methods, or settings.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Result | Evidence |
|------|--------|----------|
| I. SOLID Design | PASS | The provider module separates envelope/entry validation, formatting (incl. relative/absolute reset projection), HTTP + envelope classification, and adapter orchestration; each has one reason to change. Credential, transport, and clock effects sit behind narrow injected ports. The `detailTitle` extension is one optional field flowing through layers that already own payload shaping (core validation, status service, RPC schema, state, dialog). |
| II. Modular Architecture | PASS | New module is `src/providers/zai-coding-plan/` with a public `index.ts`; it imports only `src/core` and its own files (no OpenCode SDK, server, GUI, RPC, or `process.env`). Dependency direction remains `core <- providers <- server`. The clock is accessed through an injected port per the Architecture Standards; no import-time side effects. |
| III. Extensibility and Reuse | PASS | The adapter registers through the existing production catalog factory; no core or GUI branching on the concrete provider. The foundation `ProviderAdapter` contract is reused; `detailTitle` is an optional additive field consumed by preference with a fallback, so adapters without it keep today's titles. The credential resolver is reused unchanged. |
| IV. Self-Documenting Code | PASS | Domain names (`ZaiCodingPlanUsage`, `ZaiCodingPlanWindowUsage`, `ZaiCodingPlanCredentialSource`), exported types with TSDoc, fixed message/code constants, exact contract in `contracts/zai-coding-plan-usage.md`, and README updates in the same change. No `any` crosses public boundaries. |
| V. Simplicity and Readability | PASS | One adapter module, one fixed endpoint, pure string formatting without `Intl`, strict envelope-first decoder, injected `fetch`/clock, no new dependencies, no cache, no settings changes. The added `detailTitle` field is the minimum mechanism satisfying FR-006; relative reset time is pure arithmetic over the reported instant and the injected clock. |
| Architecture Standards | PASS | Module directory with public entry and tests; dependency-cruiser enforces acyclic/forbidden imports; typecheck/Biome/depcruise/tests/build run in `bun run verify`; runtime dependencies unchanged; credential source, fetch, and clock injected at composition (`src/server/index.ts`); the request-scoped timeout timer is cleared on settle. |
| Development Workflow & Quality Gates | PASS | Specification (with 3 recorded clarifications) and plan exist; the provider and every touched core/GUI layer have public-contract tests with doubles; no live credential is required for automated tests; manual live verification is documented in `quickstart.md`; implementation is gated on `bun run verify` and `bun run pack:check`. |
| Governance | PASS | No constitutional amendment or complexity exception is required. |

**Design complexity note**: The `detailTitle` contract extension touches 7 files along the
existing payload path (core payload/validation, `ProviderStatusResult` + decoder,
`SubscriptionState` variants + transitions, controller pass-through, `StatusService`
projection, `StatusRpc` output schema, dialog title preference). This is not a layering
violation: each file already owns that payload concern, the field is optional with a
fallback, and omitting it would make FR-006 unimplementable. The RPC output schema uses
`additionalProperties: false`, so the optional property MUST be added there — this
corrects the earlier research assumption that RPC stays untouched. The timeout guard
reuses the DeepSeek pattern (request-scoped timer raced against the retrieval) because
SC-008 repeats the hard 10-second bound.

**Post-design re-evaluation (Phase 1)**: PASS. The data model, contract, and quickstart
are consistent with the specification's FR-001–FR-022 and SC-001–SC-010, including the
three clarifications (damaged weekly entry fails the whole retrieval; out-of-range values
display as reported; no special Team-key handling). No constitution violations or
complexity exceptions were introduced.

## Project Structure

### Documentation (this feature)

```text
specs/003-zai-coding-plan-adapter/
├── plan.md                          # This file (/speckit.plan output)
├── research.md                      # Phase 0 decisions and sources
├── data-model.md                    # Wire/domain/display/credential/failure models
├── quickstart.md                    # Automated and optional live validation guide
├── contracts/
│   └── zai-coding-plan-usage.md     # Adapter contract: ports, wire, display, failures
├── checklists/
│   └── requirements.md              # Specification quality checklist (16/16)
└── tasks.md                         # Phase 2 output (/speckit.tasks; not created here)
```

### Source Code (repository root)

```text
package.json
bun.lock
tsconfig.json
vite.config.ts
vitest.config.ts
biome.json
.dependency-cruiser.cjs
README.md / README.ru.md          # Update supported providers / credential notes

src/
├── core/                          # Payload path extended with optional detailTitle
│   ├── provider-adapter.ts        # ProviderStatusPayload + detailTitle, validation
│   ├── provider-status.ts         # ProviderStatusResult loaded variant + decoder
│   ├── subscription-state.ts      # loaded/stale variants carry detailTitle
│   ├── subscription-controller.ts # Passes detailTitle through to applyFetchSuccess
│   └── ...                        # Other core files unchanged
├── rpc.ts                         # StatusRpc fetchStatus output schema: optional detailTitle
├── providers/
│   ├── index.ts                   # Production catalog; registers zai-coding-plan
│   ├── README.md                  # Updated adapter guidance and catalog notes
│   ├── deepseek/                  # Unchanged reference adapter
│   └── zai-coding-plan/           # New built-in production adapter module
│       ├── index.ts               # Public entry: factory, ports, provider ID, timeout
│       ├── constants.ts           # Endpoint, headers, envelope codes, tiers, labels, messages
│       ├── ports.ts               # Credential source, fetch transport, clock, dependencies
│       ├── errors.ts              # Failure kinds, safe error factory, abort error
│       ├── usage.ts               # Strict envelope + entry decoding into domain model
│       ├── format.ts              # Pure pill/title/details/reset-time projection
│       ├── client.ts              # Fixed-endpoint GET, HTTP + envelope classification
│       └── adapter.ts             # ProviderAdapter orchestration, 10s guard
├── server/
│   ├── index.ts                   # Injects credentials, fetch, clock for both adapters
│   ├── status-service.ts          # Includes detailTitle in loaded results
│   ├── credentials.ts             # Reused unchanged (provider-agnostic resolver)
│   └── ...                        # plugin.ts and README unchanged or doc-only
└── gui/
    ├── dialog.tsx                 # Loaded/stale titles prefer payload detailTitle
    └── ...                        # Pill, settings, client unchanged

scripts/
└── check-package.ts               # Allowlist + required files for the new module

tests/
├── contract/
│   └── zai-coding-plan-adapter.test.ts  # Adapter passes the shared contract suite
└── unit/
    ├── core/                      # detailTitle validation, state, controller tests
    ├── gui/                       # Dialog title preference tests
    ├── providers/
    │   ├── production-catalog.test.ts   # Updated for the two-adapter catalog
    │   ├── extensibility.test.ts        # Updated factory/composition check
    │   └── zai-coding-plan/
    │       ├── usage.test.ts            # Envelope/entry validation edge cases
    │       ├── format.test.ts           # Exact pill/title/details/reset output
    │       ├── adapter.test.ts          # Credentials, statuses, timeout, abort, leaks
    │       └── client.test.ts           # Request shape and classification mapping
    └── server/                    # Composition, status-service, credential reuse
```

**Structure Decision**: Single-package, two-part plugin. The new provider module
`src/providers/zai-coding-plan/` owns all Z.AI-specific behavior behind the existing
`ProviderAdapter` interface and depends only on `src/core` plus injected ports
(credential, fetch, clock). The server remains the only place that touches OpenCode SDK
context: `src/server/credentials.ts` is reused unchanged, `src/server/index.ts` binds the
`zai-coding-plan` provider ID to it and injects `globalThis.fetch` and the clock.
`src/providers/index.ts` gains a second catalog entry and dependency field. The one
foundation change is the optional `detailTitle` field flowing through the existing
payload path; GUI and RPC change only to consume and schema-declare it.

## Design Outline

### Provider module (`src/providers/zai-coding-plan/`)

- `constants.ts` holds every provider-specific value: provider ID
  (`zai-coding-plan`), endpoint URL/method, 10-second timeout, header names/values
  (`Authorization` with the raw key, `Accept-Language: en-US,en`,
  `Content-Type: application/json`), envelope field names and codes (success flag,
  success code 200, key-rejection 1000, plan-less 1113), entry type `CREDIT_LIMIT`,
  window unit/number pairs (`{3,5}` 5-hour, `{6,1}` weekly), tier map
  (`lite`→`Lite`, `pro`→`Pro`, `max`→`Max`), display labels, and the six safe
  failure messages with stable `zai-coding-plan.*` codes.
- `ports.ts` defines `ZaiCodingPlanCredentialSource` (same shape as DeepSeek's),
  the minimal `fetch`-shaped transport, `clock: () => number`, and
  `ZaiCodingPlanAdapterDependencies`.
- `usage.ts` decodes untrusted JSON strictly per [data-model.md](./data-model.md):
  envelope first (plain object, `success === true`, `code === 200`), then `data` with
  optional string `level` and non-empty `limits`; recognized `CREDIT_LIMIT` rows are
  selected by exact unit/number pair; every required field of a recognized row must be a
  finite non-negative number; duplicates of a recognized window fail; unknown rows and
  unknown fields are ignored. Produces `ZaiCodingPlanUsage` with the raw tier string and
  one mandatory 5-hour window plus an optional weekly window, or `undefined` (→
  unexpected-response failure).
- `format.ts` is pure: pill `5h usage: <pct>%`, title `GLM Coding Plan [Tier]`, detail
  blocks with thousands-grouped credit figures (integer part grouped with commas,
  fractional part as reported, no `Intl`), and reset lines combining a relative
  countdown (`Nd Nh Nm`, zero leading units omitted) with an absolute UTC instant
  (`YYYY-MM-DD HH:mm` via `Date` UTC getters, locale-independent). Remaining time below
  one minute or already elapsed renders the absolute-only `Resets: <instant> UTC` line.
- `client.ts` performs the fixed GET, classifies HTTP status (401/403 → credential
  rejected, 429 → rate limited, 5xx → unavailable, other non-200 → unexpected), and
  classifies the payload envelope before validation (1000 → credential rejected, 1113 →
  plan-less key, any other envelope failure or unrecognizable envelope/JSON →
  unexpected). Transport failures and timeouts map to unavailable. The injected
  transport mirrors `DeepSeekFetch`.
- `adapter.ts` implements `ProviderAdapter` with `providerID = "zai-coding-plan"`. Each
  `fetchStatus({ signal })` resolves credentials fresh, reads the clock once, runs the
  retrieval under the 10-second whole-operation guard linked to the caller signal
  (DeepSeek pattern: timer race + linked `AbortController`, cleanup in `finally`), and
  returns `{ pillText, detailText, detailTitle }`. Caller abort rejects as an abort
  error. No cache, no retries, no persistent state.
- `index.ts` exports `ZAI_CODING_PLAN_PROVIDER_ID`, `ZAI_CODING_PLAN_USAGE_TIMEOUT_MS`,
  the port types, and `createZaiCodingPlanAdapter(dependencies)`.

### Payload contract extension (`detailTitle`)

One optional field added along the existing payload path; adapters that omit it keep
today's behavior exactly:

1. `src/core/provider-adapter.ts` — `ProviderStatusPayload.detailTitle?: string`;
   `validateProviderStatusPayload` accepts it only when it is a non-empty,
   line-break-free string (same rules as `pillText`) and preserves absence.
2. `src/core/provider-status.ts` — the `loaded` `ProviderStatusResult` variant gains the
   optional field; the decoder passes a validated title through and rejects invalid ones.
3. `src/server/status-service.ts` — includes the validated `detailTitle` in loaded
   results when present (`exactOptionalPropertyTypes`-safe conditional spread).
4. `src/rpc.ts` — `fetchStatus` output schema gains the optional
   `detailTitle: { type: "string", minLength: 1 }` property (required by
   `additionalProperties: false`).
5. `src/core/subscription-state.ts` — `loaded` and `stale` variants carry the field;
   `applyFetchSuccess` copies it, `applyFetchFailure` preserves it into stale.
6. `src/core/subscription-controller.ts` — forwards the field from the result into
   `applyFetchSuccess`.
7. `src/gui/dialog.tsx` — loaded/stale titles render `state.detailTitle` when present,
   otherwise the existing `dialog.loaded.title` / `dialog.stale.title` copy keys; the
   failed title and all other fixed strings are unchanged.

### Server composition and production catalog

- `src/providers/index.ts` adds `zaiCodingPlan: ZaiCodingPlanAdapterDependencies` to
  `ProductionAdapterDependencies` and returns `[deepseek, zaiCodingPlan]` adapters. The
  production catalog becomes `["deepseek", "zai-coding-plan"]`.
- `src/server/index.ts` injects for the new adapter:
  `resolveOpenCodeApiKey(context, ZAI_CODING_PLAN_PROVIDER_ID, signal)` (existing
  resolver, unchanged), `globalThis.fetch`, and `() => Date.now()`. The
  `zai-coding-plan` provider's credential is an API key entered through the provider
  connect flow; the resolver's provider/integration/connection chain already covers it
  (observed integration ID `zai-coding-plan` with an active stored key connection).
- `scripts/check-package.ts` allows `src/providers/zai-coding-plan/**` and requires its
  `index.ts` and `adapter.ts` in the tarball; tests/fixtures/specs exclusions unchanged.
- Documentation (`README.md`, `README.ru.md`, `src/providers/README.md`) is updated in
  the same change.

### Failure and state behavior

Expected failures throw `ProviderAdapterError` with the fixed message and stable code
from [contracts/zai-coding-plan-usage.md](./contracts/zai-coding-plan-usage.md);
`StatusService` maps them exactly as in the foundation, and cancellation propagates.
First-retrieval failure shows `Failed to get data!`; later failure keeps the last
successful title and breakdown as `stale` (the title survives because stale carries the
payload) with the safe error reason; recovery clears stale. The existing controller,
refresh, settings, dialog, and focus behavior is otherwise unchanged.

### Test coverage

- Contract suite for the new adapter with deterministic success/failure/slow doubles and
  a secret-leak check.
- Pure validation/format tests covering every acceptance scenario and edge case: full
  live-shape fixture (both windows), only-5h fixture, unknown/missing tier, non-integer
  percentage, out-of-range values (percentage > 100, used > allowance), damaged weekly
  entry, missing/duplicate windows, unknown entry kinds, negative/non-numeric fields,
  reset-in-past, large credit figures grouping, relative unit omission.
- Adapter/client tests: per-retrieval credential resolution and changes, missing key,
  exact request URL/method/headers (raw-key authorization, no Bearer), envelope
  classification (success, 1000, 1113, unknown failure codes, `success:false` with
  success code, missing envelope), HTTP 401/403/429/5xx/other, malformed JSON, network
  failure, 10-second timeout including a transport that ignores abort, caller abort,
  timer cleanup, no retries/cache, fixed endpoint ignoring provider settings, and no
  key/header/body/description/console leakage.
- `detailTitle` pipeline tests: payload validation (absent/valid/invalid), result
  decoding, StatusService projection, RPC schema acceptance, state transitions (loaded →
  stale keeps the title), controller pass-through, dialog title preference (loaded/stale
  with and without title, failed unchanged).
- Server composition tests: production catalog registers both adapters; the injected
  factory wires the credential resolver for `zai-coding-plan`; non-Z.AI providers
  (including the pay-as-you-go `zai`) stay hidden with zero requests.
- Package guard tests updated for the two-module allowlist.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitution violations or complexity exceptions are required. The `detailTitle`
pipeline and the timeout/cancellation guard are documented in the Constitution Check as
minimal mechanisms for FR-006 and SC-008 rather than entered as violations.

## Open Risks

| Risk | Handling |
|------|----------|
| The quota service is undocumented and has drifted (temporary 401s on the canonical path, a now-defunct alternative path, legacy token/time entry kinds). | Strict envelope-first decoding maps every unrecognized shape to the safe unexpected-response failure; the pill follows failed/stale behavior. Spec/contract are amended first if Z.AI changes the live shape again. |
| Auth failures arrive inside HTTP 200 (`success:false`, code 1000); unknown failure codes are undocumented. | Envelope classification recognizes only 1000 and 1113; everything else is unexpected. HTTP 401/403 additionally map to credential rejection for drift resilience. |
| The provider's `msg` may be non-English (observed Chinese). | Provider-supplied descriptions are never surfaced; messages are fixed English constants. |
| Team-plan keys cannot be reliably distinguished from personal keys. | No special handling (clarification 3): responses display per general rules; an unrecognized tier yields the `GLM Coding Plan` title. |
| `detailTitle` requires an RPC schema change, correcting the earlier "RPC untouched" assumption. | One optional property in the existing `fetchStatus` output schema; decode path already tolerates absence; fallback titles keep adapters without the field on today's behavior. |
| Relative reset times go stale between refreshes. | By design (FR-009): computed at retrieval from the injected clock; the existing refresh cadence governs updates. Live ticking is out of scope. |
| Live verification needs a valid personal-plan credential; the research key must be revoked. | Automated tests use doubles only; quickstart documents optional live steps. The temporary research key is to be revoked by the user after verification. |

## Generated Artifacts

- [research.md](./research.md) — Phase 0 decisions, sources, and resolved unknowns.
- [data-model.md](./data-model.md) — wire/domain/display/credential/failure models and
  state mapping.
- [contracts/zai-coding-plan-usage.md](./contracts/zai-coding-plan-usage.md) — adapter
  contract: identity, ports, HTTP request, envelope, validation, formatting, failures,
  payload extension, contract suite.
- [quickstart.md](./quickstart.md) — automated and optional live validation guide.
