# Implementation Plan: Moonshot Balance Adapters

**Branch**: `004-moonshot-balance-adapters` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-moonshot-balance-adapters/spec.md`

## Summary

Add the second built-in production adapter package for the Moonshot AI pay-as-you-go
Open Platforms: two adapter instances of one shared implementation for the official
OpenCode providers `moonshotai` (global, `https://api.moonshot.ai/v1/users/me/balance`)
and `moonshotai-cn` (China, `https://api.moonshot.cn/v1/users/me/balance`). Each
retrieval resolves its own provider's active credential (stored key or environment-backed
`MOONSHOT_API_KEY`), calls its platform's fixed balance endpoint with `Authorization:
Bearer <key>`, validates the envelope strictly (success keyed on the documented
`code = 0` rule; three finite JSON-number figures: `available_balance`, `voucher_balance`,
`cash_balance`), and returns display-ready text through the existing `ProviderAdapter`
contract.

The pill shows the available balance with the platform currency symbol (`$`/`¥`) in full
reported precision, or exactly `Insufficient balance` when the reported available balance
is ≤ 0 — the documented boundary at which inference calls are rejected, and the only
value the adapter derives. The modal shows the platform currency heading (`USD`/`CNY`),
the available/voucher/cash breakdown (negative cash rendered `-$2.5`), and one
`Sufficient for API calls: Yes|No` line. Missing, rejected (incl. the documented
cross-platform key mismatch), rate-limited, unavailable, timed-out, and malformed
conditions map to fixed safe messages that name the platform (`Moonshot AI` /
`Moonshot AI (China)`); keys, headers, raw bodies, and provider text never reach the GUI
or logs. No core, RPC, GUI, server-service, or settings changes: the foundation payload
shape already carries everything this feature needs.

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict mode, `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`); Node.js >= 22.12; Bun 1.4.5 (package manager/scripts);
OpenCode Desktop 2.5.1.

**Primary Dependencies**: Existing `@opencode/plugin` 2.5.1 via the existing
provider-agnostic `resolveOpenCodeApiKey` resolver (no new SDK APIs). Native `fetch` is
injected at server composition; no new runtime dependency. Existing `effect` 4.1.0 and
`solid-js` 1.9.21 remain app-provided peers and are untouched. Dev tooling unchanged:
Vitest 5.1.2, jsdom 31.3.0, Biome 2.6.11, dependency-cruiser 18.9.1, Vite 7.3.8.

**Storage**: None new. Credentials are never persisted by the plugin, copied into plugin
settings, or sent to the GUI. Balance snapshots are not cached persistently or shared
across targets. Existing refresh settings are unchanged.

**Testing**: Vitest unit/contract tests with deterministic fake `fetch` and fake
`MoonshotCredentialSource`; fake timers for the 10-second timeout; the shared adapter
contract suite instantiated per platform; parameterized unit suites asserting both
platforms' exact display output and failure messages; server composition, catalog, and
package-guard tests updated to four adapters; dependency-cruiser boundary checks;
`bun run pack:check`.

**Target Platform**: OpenCode Desktop 2.5.1 on macOS, Linux, and Windows; server plugin
runtime with native `fetch`. No GUI bundle change: the dialog/pill code is untouched
(this feature needs no `detailTitle`).

**Project Type**: Single npm package; OpenCode Desktop plugin with server and GUI parts.
This feature adds one provider module instantiated twice, catalog/composition entries,
package-guard allowlist entries, tests, and documentation.

**Performance Goals**: Each retrieval completes or fails within 10 seconds (whole
operation including credential resolution, HTTP, parse, and validation), so the pill
leaves `Retrieving data...` within 11 seconds of retrieval start (SC-007). One balance
request per controller retrieval; no internal retry loop or cache. The existing refresh
schedule (default 180 seconds, 30–3600 configurable) is unchanged.

**Constraints**: Only `providerID` exactly `moonshotai` or `moonshotai-cn` activates an
adapter; the Kimi For Coding subscription providers never match. Each instance uses only
its own platform's fixed endpoint, credential source, currency, and display name —
no fallback between platforms (FR-009). Success classification follows the documented
envelope rule (`code = 0`); `status`/`scode` are ignored; unknown fields are ignored.
Amounts are JSON numbers validated as finite and rendered in shortest exact round-trip
decimal form without `Intl`, rounding, or grouping; negative values are valid data and
render `-` before the symbol. Insufficiency (`availableBalance > 0` is false) is derived
at display time only. Failure messages are fixed safe English strings per platform;
keys, headers, raw bodies never appear in output, errors, or logs.

**Scale/Scope**: Two built-in production adapters from one module (`moonshotai`,
`moonshotai-cn`); one fixed GET endpoint per platform; one adapter instance per platform
per plugin setup; one retrieval per active target refresh; three figures per response.
No new screens, RPC methods, settings, or payload fields.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Result | Evidence |
|------|--------|----------|
| I. SOLID Design | PASS | The module separates validation (untrusted wire → domain), pure formatting (incl. the documented sufficiency derivation), HTTP + status classification, and adapter orchestration; each has one reason to change. Platform variation is data (`MoonshotPlatform`), not branching logic. Credential and transport effects sit behind narrow injected ports. |
| II. Modular Architecture | PASS | New module `src/providers/moonshot/` with a public `index.ts`; imports only `src/core` and its own files (no OpenCode SDK, server, GUI, RPC, `process.env`). Dependency direction stays `core <- providers <- server`. No import-time side effects; no global state. |
| III. Extensibility and Reuse | PASS | Both instances register through the existing production catalog factory; no core or GUI branching on the concrete provider. The foundation `ProviderAdapter` contract and the credential resolver are reused unchanged; no payload changes are needed (unlike feature 003, no `detailTitle`). |
| IV. Self-Documenting Code | PASS | Domain names (`MoonshotPlatform`, `MoonshotBalance`, `MoonshotCredentialSource`), exported types with TSDoc, fixed message/code constants (`moonshotai.*`, `moonshotai-cn.*`), exact contract in `contracts/moonshot-balance.md`, README updates in the same change. No `any` crosses public boundaries. |
| V. Simplicity and Readability | PASS | One module instantiated twice, one fixed endpoint per instance, pure string formatting without `Intl`, strict decoder, injected `fetch`, no clock port (no relative times), no cache, no settings changes, no foundation changes. The sufficiency derivation is a one-line pure check at display time; the `Insufficient balance` copy is a per-module constant (duplicated, not hoisted — no speculative shared display module). |
| Architecture Standards | PASS | Module directory with public entry and tests; dependency-cruiser enforces acyclic/forbidden imports; typecheck/Biome/depcruise/tests/build run in `bun run verify`; runtime dependencies unchanged; credentials and fetch injected at composition (`src/server/index.ts`); the request-scoped timeout timer is cleared on settle. |
| Development Workflow & Quality Gates | PASS | Specification and plan exist; the provider module gets public-contract tests with doubles (contract suite × 2 platforms); no live credential is required for automated tests; manual live verification documented in `quickstart.md`; implementation gated on `bun run verify` and `bun run pack:check`. |
| Governance | PASS | No constitutional amendment or complexity exception is required. |

**Post-design re-evaluation (Phase 1)**: PASS. The data model, contract, and quickstart
are consistent with the specification's FR-001–FR-020 and SC-001–SC-008. No foundation
files are touched; no constitution violations or complexity exceptions were introduced.

## Project Structure

### Documentation (this feature)

```text
specs/004-moonshot-balance-adapters/
├── plan.md                        # This file (/speckit.plan output)
├── research.md                    # Phase 0 decisions and sources
├── data-model.md                  # Wire/domain/platform/display/credential/failure models
├── quickstart.md                  # Automated and optional live validation guide
├── contracts/
│   └── moonshot-balance.md        # Adapter contract: platforms, ports, wire, display, failures
├── checklists/
│   └── requirements.md            # Specification quality checklist (16/16)
└── tasks.md                       # Phase 2 output (/speckit.tasks; not created here)
```

### Source Code (repository root)

```text
package.json / bun.lock / tsconfig.json / vite.config.ts / vitest.config.ts / biome.json
.dependency-cruiser.cjs
README.md / README.ru.md          # Update supported providers / credential notes

src/
├── core/                          # Unchanged (payload already carries pill + details)
├── rpc.ts                         # Unchanged
├── providers/
│   ├── index.ts                   # Production catalog: four adapters; two new dependency fields
│   ├── README.md                  # Updated guidance + Moonshot module section
│   ├── deepseek/                  # Unchanged reference (string amounts, sufficiency flag)
│   ├── zai-coding-plan/           # Unchanged (clock-based quota adapter)
│   └── moonshot/                  # New built-in production adapter module (two instances)
│       ├── index.ts               # Public entry: platform configs, factory, ports, timeout
│       ├── constants.ts           # Platform configs, endpoint fields, labels, messages/codes
│       ├── ports.ts               # Credential source, fetch transport, platform type, deps
│       ├── errors.ts              # Failure kinds, platform-aware safe error factory, abort
│       ├── balance.ts             # Strict untrusted-envelope decoder → MoonshotBalance
│       ├── format.ts              # Pure pill/details projection, sufficiency derivation
│       ├── client.ts              # Fixed-endpoint GET, status classification, JSON parsing
│       └── adapter.ts             # ProviderAdapter orchestration, 10s whole-operation guard
└── server/
    ├── index.ts                   # Injects per-platform credential resolver + fetch
    ├── credentials.ts             # Reused unchanged (provider-agnostic resolver)
    └── ...                        # plugin.ts, status-service.ts unchanged

scripts/
└── check-package.ts               # Allowlist prefix + required entry files for moonshot/

tests/
├── contract/
│   └── moonshot-adapter.test.ts   # Shared contract suite run once per platform instance
└── unit/
    ├── providers/
    │   ├── production-catalog.test.ts   # Four-adapter catalog
    │   ├── extensibility.test.ts        # Updated factory/composition check
    │   └── moonshot/
    │       ├── balance.test.ts          # Envelope/figure validation edge cases
    │       ├── format.test.ts           # Exact pill/details output per platform
    │       ├── client.test.ts           # Request shape and status classification
    │       └── adapter.test.ts          # Credentials, statuses, timeout, abort, leaks
    └── server/                    # Composition with two Moonshot bindings
```

**Structure Decision**: Single-package plugin. The new provider module
`src/providers/moonshot/` owns all Moonshot-specific behavior behind the existing
`ProviderAdapter` interface and depends only on `src/core` plus injected ports
(credential, fetch). Platform variation lives entirely in a `MoonshotPlatform` constant
(provider ID, display name, endpoint, currency code, currency symbol); one factory builds
both instances. The server remains the only place that touches OpenCode SDK context:
`src/server/credentials.ts` is reused unchanged, `src/server/index.ts` binds each
platform's provider ID to the shared resolver and injects `globalThis.fetch`.
`src/providers/index.ts` gains two catalog entries and two dependency fields; core, RPC,
GUI, settings, and status-service are untouched.

## Design Outline

### Provider module (`src/providers/moonshot/`)

- `constants.ts` holds every provider-specific value: the two `MoonshotPlatform` configs
  (IDs `moonshotai` / `moonshotai-cn`, display names `Moonshot AI` / `Moonshot AI
  (China)`, balance URLs, `USD`/`$` and `CNY`/`¥`), the fixed endpoint path fields
  (`Authorization: Bearer`, `Accept: application/json`), the 10-second timeout, wire
  field names (`code`, `data`, `available_balance`, `voucher_balance`, `cash_balance`),
  display labels (`Available balance:`, `Voucher balance:`, `Cash balance:`,
  `Sufficient for API calls: Yes|No`), the `Insufficient balance` pill constant, and the
  five safe failure messages with stable `<providerID>.<kind>` codes.
- `ports.ts` defines `MoonshotCredentialSource` (same shape as the other adapters'),
  the minimal `fetch`-shaped transport, `MoonshotPlatform`, and
  `MoonshotAdapterDependencies { platform, credentials, fetch }`.
- `balance.ts` decodes untrusted JSON strictly per [data-model.md](./data-model.md):
  plain object; `code === 0` (documented envelope rule); plain-object `data`; the three
  figures present, numeric, and finite; any sign valid; unknown fields (`scode`,
  `status`, extras) ignored. Returns `MoonshotBalance` or `undefined` (→
  unexpected-response failure).
- `format.ts` is pure: amounts render in shortest exact round-trip decimal form without
  `Intl`/rounding/grouping, `-` before the symbol when negative; pill is
  `<symbol><available>` or `Insufficient balance` when `available <= 0` (the only
  derivation, FR-006); details are the `<currencyCode>` heading, the three labelled
  lines, a blank line, and `Sufficient for API calls: Yes|No` derived from
  `available > 0`. No `detailTitle` is produced.
- `client.ts` performs the instance's fixed GET, classifies HTTP status (401/403 →
  credential rejected, 429 → rate limited, 5xx → unavailable, other non-200 →
  unexpected), parses JSON via the injected transport, and never retries or caches.
- `adapter.ts` implements `ProviderAdapter` for the instance's `providerID`: per-retrieval
  credential resolution, the 10-second whole-operation guard linked to the caller signal
  (DeepSeek pattern: request-scoped timer race + linked `AbortController`, cleanup in
  `finally`), and the formatted `{ pillText, detailText }` payload. Caller abort rejects
  as an abort error; no clock port is needed (no relative times).
- `index.ts` exports the platform configs, provider IDs, timeout constant, port types,
  and `createMoonshotBalanceAdapter(platform, dependencies)`.

### Server composition and production catalog

- `src/providers/index.ts` adds `moonshotAi` / `moonshotAiCn` to
  `ProductionAdapterDependencies` and returns `[deepseek, zaiCodingPlan, moonshotAi,
  moonshotAiCn]`; the catalog becomes `["deepseek", "zai-coding-plan", "moonshotai",
  "moonshotai-cn"]`.
- `src/server/index.ts` injects for each instance:
  `resolveOpenCodeApiKey(context, <MOONSHOT_PROVIDER_ID>, signal)` (existing resolver,
  unchanged) and `globalThis.fetch`. Both providers accept stored key connections
  (`opencode auth login`) and environment-backed `MOONSHOT_API_KEY` connections when
  active — covered by the existing resolver chain.
- `scripts/check-package.ts` adds the `src/providers/moonshot/` prefix and requires its
  `index.ts` and `adapter.ts`; tests/fixtures/specs exclusions unchanged.
- Documentation (`README.md`, `README.ru.md`, `src/providers/README.md`) updated in the
  same change.

### Failure and state behavior

Expected failures throw `ProviderAdapterError` with the platform's fixed message and
stable code from [contracts/moonshot-balance.md](./contracts/moonshot-balance.md);
`StatusService` maps them exactly as in the foundation, and cancellation propagates.
First-retrieval failure shows `Failed to get data!`; later failure keeps the last
balance as `stale` with the safe error reason; recovery clears stale. An available
balance ≤ 0 is a loaded state (`Insufficient balance`), never a failure. The existing
controller, refresh, settings, dialog, and focus behavior is otherwise unchanged.

### Test coverage

- Contract suite run twice (per platform instance) with deterministic success/failure/
  slow doubles and a secret-leak check.
- Parameterized unit suites per platform: full validation edge cases (non-zero/missing
  `code`, non-object `data`, string/missing/non-finite figures, negative figures valid,
  `scode`/`status`/unknown fields ignored), exact display output (documented example
  figures, `¥`/CNY variant, zero and negative available, negative cash `-$2.5`,
  full-precision amounts, no grouping), HTTP 401/403/429/5xx/other mapping, malformed
  JSON, network failure, 10-second timeout including transports that ignore abort,
  caller abort, timer cleanup, no retries/cache, per-retrieval credential resolution and
  changes, exact request shape (`GET`, fixed platform URL, `Bearer` authorization,
  `Accept` header), fixed endpoint ignoring provider settings, and no
  key/header/body/console leakage.
- Platform isolation tests: each instance sends only its own platform's key to its own
  platform's URL with its own currency and messages; no cross-platform fallback.
- Catalog/composition tests: four adapters registered; both Moonshot bindings wired to
  the shared resolver with their own provider IDs; Kimi For Coding and other provider
  IDs stay hidden with zero requests.
- Package guard tests updated for the new allowlist prefix.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitution violations or complexity exceptions are required. The platform
configuration object and the 10-second guard are minimal mechanisms for FR-001/FR-003
and SC-007 rather than tracked violations.

## Open Risks

| Risk | Handling |
|------|----------|
| Both OpenCode providers declare the same env variable (`MOONSHOT_API_KEY`); a user relying on one env key across both platforms sends a global key to the China endpoint (or vice versa). | Documented platform key isolation (401) maps to the per-platform key-rejected message; structural per-instance binding prevents any other cross-platform reuse. quickstart covers the scenario. |
| Amounts are JSON numbers, so trailing zeros are not representable after parsing (reported `8.0` renders `8`). | Shortest exact round-trip rendering is the pinned contract rule (R2); no rounding or precision loss is possible, and acceptance fixtures use the documented example figures. |
| Values with magnitude ≥ 1e21 would render in scientific notation per language semantics. | Outside realistic account balances; the decoder accepts any finite number (no invented failure), and the contract records `String(number)` semantics explicitly. |
| HTTP 403 may indicate an IP-allowlist rejection rather than a bad key. | Mapped to the key-rejected message for adapter-convention consistency; recorded as a spec-level tradeoff, revisitable without contract changes. |
| The balance endpoint documents only 200/401/500 responses; other statuses are undocumented. | Any non-200 outside the recognized map is `unexpected_response`; 429/5xx mappings follow the platform-wide error page. |
| Live verification needs a valid prepaid key per platform. | Automated tests use doubles only; quickstart documents optional live steps per platform. |

## Generated Artifacts

- [research.md](./research.md) — Phase 0 decisions, sources, and resolved unknowns.
- [data-model.md](./data-model.md) — platform/wire/domain/display/credential/failure
  models and state mapping.
- [contracts/moonshot-balance.md](./contracts/moonshot-balance.md) — adapter contract:
  identity, platforms, ports, HTTP request, validation, display, failures, registration,
  contract suite.
- [quickstart.md](./quickstart.md) — automated and optional live validation guide.
