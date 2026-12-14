# Implementation Plan: DeepSeek Balance Adapter

**Branch**: `002-deepseek-balance-adapter` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-deepseek-balance-adapter/spec.md`

## Summary

Add the first built-in production provider adapter for the official DeepSeek provider
(`providerID: "deepseek"`). The adapter retrieves the active account's prepaid balance
from DeepSeek's official `GET https://api.deepseek.com/user/balance` endpoint using the
DeepSeek credential already active in OpenCode, validates the response strictly, and
returns normalized pill and modal text through the existing `ProviderAdapter` contract.

The pill shows currency-formatted total balances in response order, or
`Insufficient balance` in the loaded state when DeepSeek reports insufficient balance.
The modal shows each currency's total, granted, and topped-up balance plus
`Sufficient for API calls: Yes/No`. Missing, rejected, insufficient-balance (HTTP 402),
rate-limited, unavailable, timed-out, network-failed, and malformed-response conditions
map to fixed safe messages; secrets and raw payloads never reach the GUI or logs.

The production catalog registers the DeepSeek adapter. The server composition resolves
the active DeepSeek credential through OpenCode's provider/integration connection APIs
and injects the credential source and HTTP transport into the adapter. No GUI, RPC
schema, settings, core state-machine, or lifecycle behavior changes are required.

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict mode, `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`); Node.js >= 22.12; Bun 1.4.5 (package manager/scripts);
OpenCode Desktop 2.5.1.

**Primary Dependencies**: Existing `@opencode/plugin` 2.5.1 (server plugin context's
`provider.get` and `integration.connection.active/resolve` APIs, documented integration
connections, RPC; no new SDK APIs beyond the pinned package). Native `fetch` is injected
at server composition; no new runtime dependency is added. Existing `effect` 4.1.0 and
`solid-js` 1.9.21 remain app-provided peers. Existing dev tooling: Vitest 5.1.2, jsdom
31.3.0, `@solidjs/testing-library` 0.8.10, Biome 2.6.11, dependency-cruiser 18.9.1,
Vite 7.3.8, `vite-plugin-solid` 2.11.17.

**Storage**: None new. DeepSeek credentials are never persisted by the plugin, copied
into plugin settings, or sent to the GUI. Balances are not cached persistently or shared
across targets. Existing `Store.global` refresh settings are unchanged.

**Testing**: Vitest unit/contract tests with deterministic fake `fetch` and fake
`DeepSeekCredentialSource`; fake timers for the 10-second timeout; the existing adapter
contract suite; server credential-resolver tests with fake provider/integration context;
`StatusService`/server composition tests; dependency-cruiser boundary checks; existing
Solid UI/controller tests as regression coverage; `bun run pack:check` and fixture build
checks.

**Target Platform**: OpenCode Desktop 2.5.1 on macOS, Linux, and Windows; server plugin
runtime with native `fetch`; GUI bundle unchanged. GUI SDK remains experimental and
pinned via `@opencode/plugin@2.5.1`; retest on OpenCode upgrades.

**Project Type**: Single npm package; OpenCode Desktop plugin with server and GUI parts
(no TUI part). This feature modifies the server/provider side only, plus tests, package
guard, and documentation.

**Performance Goals**: Each retrieval completes or fails within 10 seconds (whole
operation including credential resolution, HTTP, parse, and validation), so the pill
leaves `Retrieving data...` within 11 seconds of retrieval start (SC-007). One balance
request per controller retrieval; no internal retry loop or cache. Existing refresh
schedule (default 180 seconds, 30–3600 configurable) is unchanged.

**Constraints**: Only `providerID` exactly `deepseek` activates the adapter; the official
endpoint is fixed and provider `settings.baseURL`/custom balance endpoints/proxies are
ignored for balance retrieval. Credentials come only from OpenCode's active DeepSeek
provider connection (stored key or active environment connection), resolved per
retrieval. No plugin-specific key; no new runtime dependency; no changes to status RPC,
GUI rendering, titles/labels, focus behavior, settings, refresh scheduling, or
persistence. Response validation is strict (required fields, non-empty list, unique
valid three-letter uppercase currency, non-negative decimal strings preserved exactly).
Failure messages are fixed safe strings; API keys, headers, raw response bodies, and raw
transport errors never appear in output, errors, or logs.

**Scale/Scope**: One built-in production adapter (`deepseek`); one fixed DeepSeek GET
endpoint; one provider record per server; one adapter instance per plugin setup; one
retrieval per active target refresh; response may contain multiple currency entries
(displayed in order, no fixed maximum). No new screens, RPC methods, or settings.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Result | Evidence |
|------|--------|----------|
| I. SOLID Design | PASS | Provider module separates response validation, formatting, HTTP call, error mapping, and adapter orchestration; each has one reason to change. Credential and transport effects sit behind narrow injected ports. Server credential resolution is a separate module. GUI/RPC/core consumers are untouched. |
| II. Modular Architecture | PASS | New module is `src/providers/deepseek/` with a public `index.ts`; it imports only `src/core` and its own files (no OpenCode SDK, server, GUI, RPC, or `process.env`). Dependency direction remains `core <- providers <- server`, with server composition adapting OpenCode APIs to the provider's credential port. Network/config are accessed through injected ports at the composition root; no import-time side effects. |
| III. Extensibility and Reuse | PASS | Built-in adapters are registered through the production catalog factory in `src/providers/index.ts`; no core or GUI branching on DeepSeek. The foundation `ProviderAdapter` contract is reused unchanged, and the DeepSeek adapter passes the existing contract suite with provider doubles. The server adapter-factory source remains compatible with static arrays and existing factories. |
| IV. Self-Documenting Code | PASS | Domain names (`DeepSeekBalance`, `DeepSeekBalanceEntry`, `DeepSeekCredentialSource`), explicit exported types/TSDoc, fixed message constants, exact contract in `contracts/deepseek-balance.md`, and updated READMEs in the same change. No `any` crosses public boundaries. |
| V. Simplicity and Readability | PASS | One adapter module, one fixed endpoint, pure string formatting (no `Intl`/number parsing), strict parser, injected `fetch`, no new dependencies, no cache, no RPC/GUI changes. The only added complexity is the per-request timeout/cancellation guard, justified by SC-007 and recorded below rather than treated as a violation. |
| Architecture Standards | PASS | Module directory with public entry and tests; dependency-cruiser enforces acyclic/forbidden imports; typecheck/Biome/depcruise/tests/build run in `bun run verify`; runtime dependencies unchanged; credential source and fetch injected at composition (`src/server/index.ts`); only a request-scoped timeout timer, cleared on settle, with no import-time side effects. |
| Development Workflow & Quality Gates | PASS | Specification and plan exist; every provider/server module has public-contract tests with doubles/sandbox; no live credential is required for automated tests; manual live verification is documented in `quickstart.md`; implementation is gated on typecheck, lint, dependency-cruiser, tests, build, and pack checks. |
| Governance | PASS | No constitutional amendment is required; no principle violation or complexity exception is introduced. |

**Design complexity note**: The timeout guard uses a request-scoped timer plus a race
against the retrieval operation, in addition to aborting the injected transport, so a
transport that ignores `AbortSignal` still cannot leave the pill in `Retrieving data...`
past the 10-second contract. This is the minimum mechanism satisfying FR-003 and SC-007
and is cleared on every success/failure/abort path.

**Post-design re-evaluation (Phase 1)**: PASS. The data model, DeepSeek contract, and
quickstart are consistent with the specification's FR-001–FR-020 and SC-001–SC-008. The
foundation RPC, GUI, controller, settings, and tests remain unchanged except for
production-catalog/package-guard updates required by adding the first built-in adapter.
No constitution violations or complexity exceptions were introduced.

## Project Structure

### Documentation (this feature)

```text
specs/002-deepseek-balance-adapter/
├── plan.md                      # This file (/speckit.plan output)
├── research.md                  # Phase 0 decisions and sources
├── data-model.md                # Entities, validation, failure/state mapping
├── quickstart.md                # Automated and optional live validation guide
├── contracts/
│   └── deepseek-balance.md      # DeepSeek wire, credential, display, failure contract
├── checklists/
│   └── requirements.md          # Specification quality checklist (16/16)
└── tasks.md                     # Phase 2 output (/speckit.tasks; not created here)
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
README.md                        # Update supported providers / credential notes

src/
├── core/                        # Unchanged contracts, state machine, settings
├── rpc.ts                       # Unchanged status RPC contract
├── providers/                   # Built-in provider adapters
│   ├── index.ts                 # Production catalog factory; registers DeepSeek
│   ├── README.md                # Updated adapter authoring/registration guidance
│   └── deepseek/                # New built-in production adapter module
│       ├── index.ts             # Public entry: factory and dependency types
│       ├── adapter.ts           # ProviderAdapter orchestration, timeout/cancellation
│       ├── balance.ts           # Strict response decoding/validation into domain model
│       ├── format.ts            # Pure pill/modal text projection
│       ├── client.ts            # Fixed-endpoint GET, status/transport failure mapping
│       └── errors.ts            # Safe message/code constants and error factory
├── server/                      # OpenCode server part
│   ├── index.ts                 # Production composition: credentials + fetch + catalog
│   ├── plugin.ts                # Pass setup context to adapter factory source
│   ├── credentials.ts           # New OpenCode provider/integration credential resolver
│   ├── status-service.ts        # Unchanged adapter lookup/validation/error mapping
│   └── README.md                # Updated composition and credential notes
└── gui/                         # Unchanged pill, dialog, settings, client, setup

scripts/
├── check-package.ts             # Update allowlist for built-in DeepSeek module
└── ...                          # Other scripts unchanged

tests/
├── contract/
│   ├── adapter-suite.ts         # Unchanged foundation contract suite
│   ├── provider-adapter.test.ts # Existing fixture adapter contract
│   └── deepseek-adapter.test.ts # New: DeepSeek adapter passes the suite
├── unit/
│   ├── core/                    # Unchanged
│   ├── gui/                     # Existing regression tests; add catalog regression if needed
│   ├── providers/
│   │   ├── production-catalog.test.ts  # Updated for DeepSeek production catalog
│   │   ├── extensibility.test.ts       # Updated factory-context/composition check
│   │   └── deepseek/
│   │       ├── balance.test.ts         # Validation/edge cases
│   │       ├── format.test.ts          # Exact pill/modal output
│   │       ├── adapter.test.ts         # Credentials, HTTP statuses, timeout, abort, leaks
│   │       └── client.test.ts          # Request shape and transport failure mapping
│   └── server/
│       ├── plugin.test.ts              # Updated factory context/production entry
│       ├── status-service.test.ts      # Existing behavior; add DeepSeek error mapping if needed
│       └── credentials.test.ts         # Active key resolution via fake context
├── ui/                          # Existing dialog/settings tests (unchanged behavior)
├── helpers/                     # Existing fakes; add provider test doubles as local helpers
└── fixtures/                    # Non-production fixture adapter/package; never shipped
```

**Structure Decision**: Single-package, two-part plugin. The new provider module
`src/providers/deepseek/` owns all DeepSeek-specific behavior behind the existing
`ProviderAdapter` interface and depends only on `src/core` plus injected ports. The server
remains the only place that touches OpenCode SDK context: `src/server/credentials.ts`
resolves the active credential, `src/server/plugin.ts` passes setup context to adapter
factories, and `src/server/index.ts` composes the production catalog with the runtime
`fetch`. `src/providers/index.ts` is the production registration point. GUI and RPC are
unchanged and continue consuming only normalized `ProviderStatusResult` values.

## Design Outline

### Provider module

- `errors.ts` defines the exact safe messages and optional stable codes from
  [contracts/deepseek-balance.md](./contracts/deepseek-balance.md), plus a helper that
  throws `ProviderAdapterError` without attaching raw provider causes.
- `balance.ts` decodes untrusted JSON and validates every rule in
  [data-model.md](./data-model.md) into `DeepSeekBalance`
  (`isAvailable` + ordered unique currency entries with exact string amounts). Any
  malformed/incomplete shape, invalid currency/amount, duplicate currency, or empty list
  returns no valid balance and maps to the unexpected-response failure. Extra unknown
  fields are ignored.
- `format.ts` is pure formatting: currency prefixes (`$`, `¥`, `<CODE> `), pill join with
  ` · `, `Insufficient balance` for `isAvailable: false`, and the exact modal blocks plus
  blank lines and `Sufficient for API calls: Yes/No` line. Amount strings are never parsed
  or rounded.
- `client.ts` performs the fixed `GET https://api.deepseek.com/user/balance` with
  `Authorization: Bearer <key>` and `Accept: application/json`, classifies HTTP status
  (401/403 credential rejected, 402 insufficient balance, 429 rate limit, 5xx unavailable,
  other non-200 unexpected, 200 parse/validate), and maps transport failures to
  unavailable without exposing raw errors. The injected transport is a narrow
  `fetch`-shaped port accepting URL, method/headers/signal, and returning status +
  `json()`.
- `adapter.ts` implements `ProviderAdapter` with `providerID = "deepseek"`. On each
  `fetchStatus({ signal })` it resolves credentials fresh, performs the retrieval under a
  10-second whole-operation guard linked to the caller signal, checks cancellation
  before/after awaits, and returns the formatted payload. Caller abort rejects with an
  abort error; timeout/transport failure rejects with the unavailable
  `ProviderAdapterError`. No cache, no retries, no persistent state.
- `index.ts` exports `DEEPSEEK_PROVIDER_ID`, the timeout constant for tests/contract
  documentation, `DeepSeekCredentialSource`, the minimal transport type,
  `DeepSeekAdapterDependencies`, and `createDeepSeekAdapter(dependencies)`.

### Server composition and production catalog

- `src/providers/index.ts` exports `createProductionAdapters(dependencies)` which returns
  the single DeepSeek adapter built with the supplied credential source and transport.
  The production catalog is therefore `["deepseek"]`.
- `src/server/credentials.ts` implements `resolveOpenCodeApiKey(context, providerID,
  signal)` over a narrow context slice:
  `ctx.provider.get({ providerID })` → `data.integrationID` →
  `ctx.integration.connection.active(integrationID)` →
  `ctx.integration.connection.resolve(connection)` → accept `type === "key"` with
  non-empty `key`. Missing provider/integration/connection/credential, non-key credential,
  empty key, or non-abort lookup failure returns `undefined`; caller abort throws/rejects
  as abort. No caching; environment-backed active connections resolve through the SDK.
- `src/server/plugin.ts` extends the adapter-factory source type to accept the setup
  `Plugin.Context` as a second argument while continuing to support static adapter arrays
  and factories that use only options.
- `src/server/index.ts` builds the production plugin with an adapter factory that injects
  `resolveOpenCodeApiKey` for `deepseek` and the runtime `fetch`.
- Documentation and package guard updates: `README.md`, `src/providers/README.md`,
  `src/server/README.md`, and `scripts/check-package.ts` (allow
  `src/providers/deepseek/**`; keep excluding tests/fixtures/specs/scripts and non-
  production adapters).

### Failure and state behavior

The adapter throws `ProviderAdapterError` for expected failures; `StatusService` maps
them to safe `ErrorDetail` values exactly as in the foundation, and cancellation
propagates. First-retrieval failure shows `Failed to get data!`; later failure preserves
the last successful DeepSeek balance as `stale` with the safe error; recovery clears stale.
A successful response with `is_available: false` is a normal `loaded` result with pill
`Insufficient balance` and modal `Sufficient for API calls: No`. Existing controller,
refresh, settings, dialog, and focus code is unchanged.

### Test coverage

- Contract suite for DeepSeek with deterministic success/failure/slow doubles and secret
  leak check.
- Pure validation/formatting tests covering all spec acceptance scenarios and edge cases
  (USD/CNY/other currency, multiple currencies/order, zero/positive insufficient,
  mismatched sums, precision/trailing zeros, malformed shapes, missing fields, negative/
  malformed amounts, invalid/duplicate currencies, empty list).
- Adapter/client tests covering credential per-retrieval changes, missing credential,
  exact request URL/method/headers, 401/403/402/429/5xx/other statuses, malformed JSON,
  network rejection, 10-second timeout including transport ignoring abort, caller abort
  before/during retrieval, timer cleanup, no retries/cache, fixed base URL ignoring custom
  provider settings, and no secret/header/body/console leakage.
- Server tests for active credential resolution (stored key/env key/non-key/missing/
  lookup failure/abort/credential change), factory context pass-through, production entry
  registering `deepseek`, and `StatusService` mapping.
- Regression/guard tests updating production-catalog expectations, ensuring no fixture
  import in production source, `.deepseek` module inclusion in tarball allowlist, and
  non-`deepseek` providers (including DeepSeek-named models under other provider IDs)
  staying hidden with zero DeepSeek requests.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitution violations or complexity exceptions are required. The timeout/cancellation
guard is the minimal mechanism for the spec's hard 10-second bound and is documented in
the Constitution Check rather than entered as a violation.

## Open Risks

| Risk | Handling |
|------|----------|
| DeepSeek's published API schema marks fields as optional, while the specification requires strict failure on omitted required fields (including `granted_balance`/`topped_up_balance`). | Follow the specification's explicit FR-008/edge-case rule: omitted fields are malformed. If live API responses later omit these fields, amend the specification/contract first rather than silently inventing values. |
| OpenCode's provider/integration connection methods do not accept an abort signal. | Credential resolution is a quick in-process lookup; check cancellation before/after and bound the whole retrieval with the adapter's 10-second guard. Revisit if SDK adds signal support. |
| Live DeepSeek credential verification is not part of automated tests. | Automated tests use transport/credential doubles for the full matrix; manual live validation steps are documented in `quickstart.md` for a configured account. |
| SDK/GUI compatibility on OpenCode upgrades. | Pin `@opencode/plugin@2.5.1`; server integration APIs are documented; retest on upgrades and keep provider module SDK-free. |
| Package guard could ship fixture/non-production files if allowlist is broadened incorrectly. | Allow only `src/providers/deepseek/**` plus existing `src/providers/index.ts`/`README.md`; keep tests/fixtures/specs/scripts exclusions and add guard tests. |

## Generated Artifacts

- [research.md](./research.md) — Phase 0 decisions, sources, and resolved unknowns.
- [data-model.md](./data-model.md) — wire/domain/display/credential/failure models and
  state mapping.
- [contracts/deepseek-balance.md](./contracts/deepseek-balance.md) — DeepSeek adapter
  contract: identity, credential port, HTTP request, validation, formatting, failures,
  unchanged foundation behavior, contract suite.
- [quickstart.md](./quickstart.md) — automated and optional live validation guide.
