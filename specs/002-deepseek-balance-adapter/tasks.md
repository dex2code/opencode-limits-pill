---
description: "Task list for the DeepSeek balance adapter"
---

# Tasks: DeepSeek Balance Adapter

**Input**: Design documents from `/specs/002-deepseek-balance-adapter/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/deepseek-balance.md](./contracts/deepseek-balance.md), [quickstart.md](./quickstart.md)

**Tests**: Tests are included because the project constitution requires automated tests for every module's public contract and the specification's Independent Tests and Success Criteria require simulated DeepSeek response/credential tests. The specification does not mandate TDD; tasks are nevertheless ordered test-first within each phase.

**Organization**: Tasks are grouped by user story so each story has an independent implementation and validation checkpoint.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other tasks in the same batch (different files, no dependency on an incomplete task).
- **[Story]**: User story label (`US1`–`US3`); setup, foundational, and polish tasks have no story label.
- Every task names the exact repository path that it creates or changes.

## Path Conventions

Single package at the repository root: production code in `src/`, tests in `tests/`, build scripts in `scripts/`, feature documentation in `specs/002-deepseek-balance-adapter/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Define the new provider module's public constant and port contract without adding SDK, environment, or network code.

- [X] T001 Create the DeepSeek provider public entry scaffold in `src/providers/deepseek/index.ts`: export `DEEPSEEK_PROVIDER_ID = "deepseek"`, `DEEPSEEK_BALANCE_TIMEOUT_MS = 10_000`, the `DeepSeekCredentialSource` interface (`resolveApiKey(signal: AbortSignal): Promise<string | undefined>` per `data-model.md` `DeepSeekCredentialSource.resolveApiKey`), the minimal `DeepSeekFetch`/response port types, and `DeepSeekAdapterDependencies`; do not import the OpenCode SDK, GUI, server, RPC, or read `process.env`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared response validation, safe error types, fixed-endpoint HTTP client, credential resolver, server factory context, and deterministic test doubles needed by every user story.

**Critical**: No user story work starts until this phase completes.

- [X] T002 [P] Add deterministic DeepSeek test doubles in `tests/helpers/deepseek.ts`: a scriptable transport recording URL/method/headers/signal and returning scripted status/JSON, rejecting, or hanging while ignoring abort; a mutable fake `DeepSeekCredentialSource`; and response builders for valid/malformed balance fixtures.
- [X] T003 [P] Add failing strict response-validation tests in `tests/unit/providers/deepseek/balance.test.ts` covering valid USD/CNY/multi-currency payloads, response order, `is_available` true/false, zero and positive insufficient balances, mismatched totals, precision/trailing zeros, unknown extra properties, and every malformed case from `data-model.md` (invalid JSON shapes, missing fields, empty list, malformed/negative/non-string amounts, invalid or duplicate currencies).
- [X] T004 [P] Implement safe DeepSeek message/code constants and a `ProviderAdapterError` factory in `src/providers/deepseek/errors.ts` for every condition in the failure model, enforcing `data-model.md` `ErrorDetail.message` and `ErrorDetail.code`; do not attach raw provider causes or log provider data.
- [X] T005 [P] Implement strict untrusted response validation in `src/providers/deepseek/balance.ts` producing the validated domain model; enforce every constraint in `data-model.md` for `DeepSeekBalanceResponse.is_available`, `DeepSeekBalanceResponse.balance_infos`, wire entry fields `balance_infos[].currency`, `balance_infos[].total_balance`, `balance_infos[].granted_balance`, `balance_infos[].topped_up_balance`, and produce `DeepSeekBalance.isAvailable`, `DeepSeekBalance.entries`, `DeepSeekBalanceEntry.currency`, `DeepSeekBalanceEntry.totalBalance`, `DeepSeekBalanceEntry.grantedBalance`, `DeepSeekBalanceEntry.toppedUpBalance`; preserve order and exact amount strings without parsing or recalculating.
- [X] T006 [P] Add failing HTTP client tests in `tests/unit/providers/deepseek/client.test.ts` for fixed `GET https://api.deepseek.com/user/balance`, `Authorization: Bearer` and `Accept: application/json` headers, 401/403 → rejected-key message, 402 → insufficient-balance message, 429 → rate-limit message, 5xx/network failure → unavailable message, other non-200 status/invalid JSON/malformed response → unexpected-response message, and absence of API key/header/raw body in thrown errors and console output.
- [X] T007 [P] Implement the fixed-endpoint HTTP client in `src/providers/deepseek/client.ts` using the injected transport port from `DeepSeekAdapterDependencies`: issue the fixed GET, classify statuses and transport failures through the safe messages from `src/providers/deepseek/errors.ts`, parse JSON as `unknown`, validate with `src/providers/deepseek/balance.ts`, forward cancellation to the transport signal, and never use provider `settings.baseURL`/custom endpoints or log response data.
- [X] T008 [P] Add failing server credential-resolver tests in `tests/unit/server/credentials.test.ts` using a fake provider/integration context: stored key connection, environment-backed active connection resolved to a key, missing provider/integration/connection/credential, non-key or empty key, non-abort lookup failure returning `undefined`, credential change reflected on the next call, no caching, and caller abort rejecting with an abort error.
- [X] T009 [P] Implement `resolveOpenCodeApiKey` in `src/server/credentials.ts` implementing `data-model.md` `DeepSeekCredentialSource.resolveApiKey`: `ctx.provider.get({ providerID })` → `data.integrationID` → `ctx.integration.connection.active(integrationID)` → `ctx.integration.connection.resolve(connection)` → accept only a non-empty `type: "key"` credential; never cache or persist the key, never read `process.env`, check cancellation before/after lookups, and return `undefined` for missing/non-key/lookup-failure cases.
- [X] T010 [P] Add failing `createServerPlugin` tests in `tests/unit/server/plugin.test.ts` proving the adapter factory source receives the setup `Plugin.Context` as a second argument while static adapter arrays and factories that ignore the second argument still work.
- [X] T011 Update `AdapterSource`, `ServerPluginOptions`, and `createServerPlugin` in `src/server/plugin.ts` to pass the setup `Plugin.Context` to adapter factories while preserving configuration-at-composition and existing cleanup/RPC behavior.

**Checkpoint**: Validation, safe errors, HTTP client, credential resolver, factory context, and test doubles are ready. User stories can start.

---

## Phase 3: User Story 1 — See the DeepSeek balance in the pill (Priority: P1) — MVP

**Goal**: Register the production DeepSeek adapter, show formatted balance totals or `Insufficient balance` in the pill for the official `deepseek` provider, preserve loaded/stale/refresh behavior, and hide every other provider with no DeepSeek request.

**Independent Test**: Build the production catalog with fake credential/transport doubles and simulated DeepSeek responses covering USD, CNY, multiple currencies, sufficient and insufficient balances, and refresh/stale behavior; drive the existing controller/status pipeline and verify pill text, insufficient loaded state, hiding of non-`deepseek` providers (including a DeepSeek-named model under another provider) with zero DeepSeek requests, and unchanged foundation behavior.

### Tests for User Story 1

- [X] T012 [P] [US1] Add failing DeepSeek adapter and contract tests in `tests/contract/deepseek-adapter.test.ts` (reuse `runAdapterContractSuite` with fake transport/credential doubles and a secret) and `tests/unit/providers/deepseek/adapter.test.ts` (USD `$110.00`, CNY `¥50.00`, ordered multi-currency `¥50.00 · $110.00`, other currency `EUR 12.00`, `Insufficient balance`, per-retrieval credential read without caching, basic caller abort, and deterministic payloads), plus failing pill formatter tests in `tests/unit/providers/deepseek/format.test.ts` for exact pill text, decimal preservation, and no percentage/reset/quota text.
- [X] T013 [P] [US1] Update and add failing production-catalog/composition tests in `tests/unit/providers/production-catalog.test.ts` (production catalog contains only the `deepseek` adapter; no fixture/TestAdapter import; package files unchanged), `tests/unit/providers/extensibility.test.ts` (production factory accepts injected dependencies and registers one adapter), and `tests/unit/server/plugin.test.ts` (production entry exposes `opencode-limits-pill` and adapter factory receives context).
- [X] T014 [P] [US1] Add failing pill lifecycle and provider-visibility tests in `tests/unit/providers/deepseek/pill-lifecycle.test.ts`: production adapter output flows through `StatusService`/existing controller state mapping, refresh replaces the pill, refresh failure keeps the last balance stale with the safe error, insufficient response stays loaded/openable, and non-`deepseek` providers (including another provider with a DeepSeek-named model) remain hidden with zero DeepSeek fetches.

### Implementation for User Story 1

- [X] T015 [US1] Implement currency-prefix and pill formatting in `src/providers/deepseek/format.ts` (`formatDeepSeekAmount`, `formatDeepSeekPill`) per the display contract, enforcing `data-model.md` `ProviderStatusPayload.pillText`, `DeepSeekBalance.isAvailable`, `DeepSeekBalance.entries`, `DeepSeekBalanceEntry.currency`, and `DeepSeekBalanceEntry.totalBalance`; return the formatted pill text as a temporary non-empty `detailText` for the foundation payload until User Story 2 replaces it with the breakdown.
- [X] T016 [US1] Implement `DeepSeekBalanceAdapter` in `src/providers/deepseek/adapter.ts` with `providerID = "deepseek"`: resolve `data-model.md` `DeepSeekCredentialSource.resolveApiKey` on every retrieval, call the fixed-endpoint client, return `ProviderStatusPayload.pillText` and the temporary detail text, honor caller cancellation, and keep no cache, retries, or persistent state.
- [X] T017 [US1] Implement `createDeepSeekAdapter(dependencies)` and finalize the public exports in `src/providers/deepseek/index.ts`, keeping the provider module dependent only on `src/core` and its own files.
- [X] T018 [US1] Implement the production catalog factory `createProductionAdapters(dependencies)` in `src/providers/index.ts`, registering only the DeepSeek adapter from injected dependencies and keeping the test fixture adapter out of production source.
- [X] T019 [US1] Wire the production server composition in `src/server/index.ts`: pass an adapter factory to `createServerPlugin` that calls `createProductionAdapters` with a `DeepSeekCredentialSource` bound to `resolveOpenCodeApiKey(ctx, "deepseek", signal)` and a runtime `fetch` transport; keep `listProviders` returning `providerIDs: ["deepseek"]` and `fetchStatus` returning the unchanged foundation `ProviderStatusResult` per `data-model.md` (Production catalog and RPC projection).

**Checkpoint**: User Story 1 is independently functional and is the MVP. The DeepSeek pill shows correct balances/insufficient state, refreshes, goes stale safely, hides other providers, and registers in the production catalog.

---

## Phase 4: User Story 2 — Review the balance breakdown in the modal (Priority: P2)

**Goal**: Provide the full per-currency breakdown and availability line in the existing details modal, including insufficient, stale, refresh-updated, and failed states, without changing existing titles, labels, or GUI behavior.

**Independent Test**: With simulated DeepSeek responses, activate the loaded, insufficient, stale, and failed states through the existing pill/dialog lifecycle and verify exact currency headings, labels, amounts, ordering, blank lines, `Sufficient for API calls: Yes/No`, stale error/update note, in-place refresh updates, and safe error text in the failed modal.

### Tests for User Story 2

- [X] T020 [P] [US2] Add failing modal-format tests in `tests/unit/providers/deepseek/format.test.ts` for the exact `detailText` layout: per-currency blocks in response order, labels `Total balance:`, `Granted balance:`, `Topped-up balance:`, formatted amounts including USD/CNY/fallback currency, one blank line between blocks, one blank line before the single `Sufficient for API calls: Yes/No` line, no trailing newline, insufficient responses showing reported values with `No`, and precision/mismatched-total preservation.
- [X] T021 [P] [US2] Add failing modal-behavior tests in `tests/unit/providers/deepseek/modal-behavior.test.ts` using existing `DetailsDialog`/`setup`/controller test helpers and DeepSeek payloads: loaded and insufficient modals show the breakdown, stale modal keeps the last breakdown plus the refresh error and existing last-successful-update note, an open modal updates in place when a refresh succeeds, a failed modal shows the applicable safe message instead of blank/raw output, and the existing `Subscription status` title/labels and absence of invented plan concepts remain intact.

### Implementation for User Story 2

- [X] T022 [US2] Implement exact modal breakdown formatting in `src/providers/deepseek/format.ts` (`formatDeepSeekDetails`) replacing the User Story 1 placeholder, following `data-model.md` `ProviderStatusPayload.detailText`, `DeepSeekBalance.isAvailable`, `DeepSeekBalance.entries`, `DeepSeekBalanceEntry.currency`, `DeepSeekBalanceEntry.totalBalance`, `DeepSeekBalanceEntry.grantedBalance`, and `DeepSeekBalanceEntry.toppedUpBalance`; use pure string formatting with no locale/number APIs.
- [X] T023 [US2] Wire `formatDeepSeekDetails` into `src/providers/deepseek/adapter.ts` as `ProviderStatusPayload.detailText` without changing `pillText` or loaded/insufficient state behavior; leave `src/gui/dialog.tsx`, `src/gui/pill.ts`, and `src/gui/i18n/en.ts` unchanged unless a test exposes a real integration defect.

**Checkpoint**: User Story 2 is functional; every DeepSeek pill state opens or suppresses the modal according to the unchanged foundation rules and shows the exact breakdown/safe error content.

---

## Phase 5: User Story 3 — Use DeepSeek credentials safely and diagnose failures (Priority: P3)

**Goal**: Guarantee per-retrieval active credential use, hard 10-second timeout and cancellation behavior, exact actionable safe failure messages for every DeepSeek failure mode, and no leakage of credentials, headers, raw payloads, or transport errors into output or diagnostics.

**Independent Test**: With fake credential and transport doubles, exercise missing credential, 401/403, 402, 429, 5xx, network failure, malformed response, hung request, caller abort, and credential changes/removal; verify exact messages, failed/stale behavior, timeout within 10 seconds, abort propagation, and absence of secret/header/body/stack material in results, UI, logs, and RPC payloads.

### Tests for User Story 3

- [X] T024 [P] [US3] Add failing adapter failure/timeout/security tests in `tests/unit/providers/deepseek/adapter-failures.test.ts`: exact messages/codes for missing key, 401/403, 402, 429, 5xx, other status, malformed/incomplete data, network failure; 10-second timeout with fake timers including a transport that ignores abort; caller abort before/during retrieval rejects with an abort error rather than a failed result; timer/listener cleanup; credential change/removal on the next retrieval; no retries/cache; and no API key, authorization header, raw body, transport/parse text in errors or console spies, citing `data-model.md` `DeepSeekCredentialSource.resolveApiKey`, `ErrorDetail.message`, and `ErrorDetail.code` for the tested contracts.
- [X] T025 [P] [US3] Add failing production status/security integration tests in `tests/unit/providers/deepseek/status-integration.test.ts`: wire the production catalog/`StatusService`/RPC handler and existing dialog/state projection with a fake plugin context and transport double; verify each failure maps to the exact `ErrorDetail` and failed state, abort propagates, loaded/insufficient results stay loaded, non-`deepseek` providers return `unsupported` with zero DeepSeek fetches, and no credential/header/raw body/parse error appears in RPC JSON, pill, modal, or console output.

### Implementation for User Story 3

- [X] T026 [P] [US3] Implement the 10-second whole-retrieval timeout and cancellation guard in `src/providers/deepseek/adapter.ts`: create an internal `AbortController` linked to the caller signal and a request-scoped timer, race the whole retrieval (credential resolution via `data-model.md` `DeepSeekCredentialSource.resolveApiKey`, transport, parse, validation, formatting) against timeout/abort even when the transport ignores abort, abort the transport and reject with the unavailable `ProviderAdapterError` on timeout, reject caller abort with an abort error, and clean up timers/listeners in `finally` with no retries or cache.
- [X] T027 [P] [US3] Harden active credential resolution in `src/server/credentials.ts` and verify its production binding in `src/server/index.ts` satisfies the tested `data-model.md` `DeepSeekCredentialSource.resolveApiKey` behavior: non-key/empty/missing/lookup-failure → `undefined`, abort checks before/after SDK lookups, no caching/persistence/logging of the key, and per-retrieval resolution so credential changes/removal apply on the next retrieval.
- [X] T028 [US3] Ensure safe failure mapping and leak prevention in `src/providers/deepseek/client.ts` and `src/providers/deepseek/adapter.ts` (and `src/providers/deepseek/errors.ts` if needed) satisfy the failure model in `data-model.md` `ErrorDetail.message` and `ErrorDetail.code`: exact fixed messages/codes, no raw provider causes/exceptions attached or logged, no retry/cache behavior, and caller-abort propagation; fix any failures from T024/T025.

**Checkpoint**: User Story 3 is functional; credentials are resolved safely per retrieval, the 10-second bound is enforced, and all failure modes produce the exact safe messages without leaks.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, package-content guard, validation evidence, and constitution/contract review across all stories.

- [X] T029 [P] Update `README.md`, `src/providers/README.md`, and `src/server/README.md` to describe the built-in DeepSeek prepaid-balance adapter, official `deepseek` provider scope, active OpenCode credential usage with no plugin-specific key, fixed endpoint/timeout/safe error behavior, and the remaining adapter-extension guidance; remove stale "empty production catalog" wording.
- [X] T030 [P] Update `scripts/check-package.ts` to allow the built-in `src/providers/deepseek/**` module in the tarball while continuing to reject `tests/`, `specs/`, `scripts/`, fixtures, and non-production adapters, and update any package-guard expectations in `tests/unit/providers/production-catalog.test.ts`.
- [X] T031 Run `bun run verify`, `bun run pack:check`, and `bun run fixtures:build`; resolve typecheck, Biome, dependency-cruiser, test, build, package-content, and fixture-generation failures; record the observed automated validation results in `specs/002-deepseek-balance-adapter/quickstart.md`.
- [X] T032 Run the optional live validation in `specs/002-deepseek-balance-adapter/quickstart.md` §3 only if an official DeepSeek provider credential is already configured; verify the pill, modal breakdown, hidden non-DeepSeek provider, refresh, and absence of secrets in UI/logs without copying credentials anywhere; record whether it was performed or skipped in `specs/002-deepseek-balance-adapter/quickstart.md`.
- [X] T033 Review `src/` and feature documentation against the constitution and `specs/002-deepseek-balance-adapter/contracts/deepseek-balance.md`: confirm `src/providers/deepseek/` imports only `src/core` and its own files (no OpenCode SDK, GUI, server, RPC, or `process.env`), no secrets/raw provider output are logged, production catalog/tests/docs are consistent, and `specs/002-deepseek-balance-adapter/checklists/requirements.md` remains untouched; fix any violations without weakening the contracts.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately; T001 defines the module contract.
- **Foundational (Phase 2)**: Depends on Setup; T002–T011 block every user story.
- **User Story 1 (Phase 3)**: Depends on Foundational; no dependency on US2/US3.
- **User Story 2 (Phase 4)**: Depends on US1 (it replaces the temporary detail text with the exact modal breakdown).
- **User Story 3 (Phase 5)**: Depends on US1/US2 for the complete adapter and formatting pipeline; adds timeout, credential hardening, and failure/security integration.
- **Polish (Phase 6)**: Depends on all desired user stories.

### User Story Dependencies

- **US1 (P1)**: MVP; deliver after Foundational.
- **US2 (P2)**: Can start after US1; uses the adapter payloads and existing GUI dialog without changing GUI code.
- **US3 (P3)**: Can start after US1/US2; validates and hardens credential/failure/timeout paths across the completed pipeline.

### Within Each Story

- Tests are written and fail before the corresponding implementation.
- Validation and pure formatting precede adapter/client wiring.
- Provider module implementation precedes production catalog and server composition.
- The story validation checkpoint runs before moving to the next priority.

### Parallel Opportunities

- Setup: T001 is a single scaffold task; T002/T003/T004/T005 can proceed together once the scaffold contract is fixed, then T006/T007/T008/T009/T010 and T011 follow their test-first dependencies.
- US1: T012, T013, and T014 are parallel test tasks; T015 precedes T016; T017 and T018 follow the adapter implementation; T019 follows T009, T011, T017, and T018.
- US2: T020 and T021 are parallel test tasks; T022 precedes T023.
- US3: T024 and T025 are parallel test tasks; T026 and T027 can run in parallel after tests; T028 follows T026/T027.
- Polish: T029 and T030 are parallel; T031–T033 are final gates/review.

### Parallel Example: User Story 1

```bash
# Write the three failing test groups together:
Task: "Add DeepSeek adapter/contract/pill formatting tests in tests/contract/deepseek-adapter.test.ts, tests/unit/providers/deepseek/adapter.test.ts, and tests/unit/providers/deepseek/format.test.ts"
Task: "Update production-catalog/composition tests in tests/unit/providers/production-catalog.test.ts, tests/unit/providers/extensibility.test.ts, and tests/unit/server/plugin.test.ts"
Task: "Add pill lifecycle and provider-visibility tests in tests/unit/providers/deepseek/pill-lifecycle.test.ts"
```

### Parallel Example: User Story 2

```bash
# Write the failing modal tests together:
Task: "Add modal-format tests in tests/unit/providers/deepseek/format.test.ts"
Task: "Add modal-behavior tests in tests/unit/providers/deepseek/modal-behavior.test.ts"
```

### Parallel Example: User Story 3

```bash
# Write the failing failure/timeout/security tests together:
Task: "Add adapter failure, timeout, abort, and leak tests in tests/unit/providers/deepseek/adapter-failures.test.ts"
Task: "Add production status/security integration tests in tests/unit/providers/deepseek/status-integration.test.ts"
```

---

## Data-Model Field Coverage

Every constrained field in `data-model.md` is cited by at least one implementing task.

| Constrained field | Implementing task(s) |
|-------------------|----------------------|
| `DeepSeekBalanceResponse.is_available` | T005 |
| `DeepSeekBalanceResponse.balance_infos` | T005 |
| `balance_infos[].currency` | T005 |
| `balance_infos[].total_balance` | T005 |
| `balance_infos[].granted_balance` | T005 |
| `balance_infos[].topped_up_balance` | T005 |
| `DeepSeekBalance.isAvailable` | T005, T015, T022 |
| `DeepSeekBalance.entries` | T005, T015, T022 |
| `DeepSeekBalanceEntry.currency` | T005, T015, T022 |
| `DeepSeekBalanceEntry.totalBalance` | T005, T015, T022 |
| `DeepSeekBalanceEntry.grantedBalance` | T005, T022 |
| `DeepSeekBalanceEntry.toppedUpBalance` | T005, T022 |
| `ProviderStatusPayload.pillText` | T015, T016 |
| `ProviderStatusPayload.detailText` | T022, T023 |
| `DeepSeekCredentialSource.resolveApiKey` | T001, T009, T016, T026, T027 |
| `ErrorDetail.message` | T004, T028 |
| `ErrorDetail.code` | T004, T028 |

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Setup (T001).
2. Complete Foundational (T002–T011).
3. Complete User Story 1 (T012–T019).
4. Stop and validate US1 with fake credential/transport doubles and the US1 scenarios in `quickstart.md`.
5. Demo the pill balance/insufficient/refresh/stale/hiding behavior before adding the full modal breakdown or hardening diagnostics.

### Incremental Delivery

1. Setup + Foundational → validation, client, errors, credentials, test doubles ready.
2. US1 → production DeepSeek adapter and pill behavior → validate → MVP.
3. US2 → exact modal breakdown and state visibility → validate.
4. US3 → hard 10-second timeout, credential hardening, failure diagnostics and leak checks → validate.
5. Polish → documentation, package guard, automated verification, optional live check, and constitution review.

### Parallel Team Strategy

- One developer owns the provider module pipeline in Foundational (T002–T009) because validation, errors, client, and credential resolution share types.
- After Foundational, US1 test tasks can be split; implementation tasks T015–T019 should be serialized because they edit related provider/server entry files.
- US2 and US3 can start after US1; US3 edits `adapter.ts`/`credentials.ts` while US2 finishes `format.ts`/`adapter.ts`, so serialize shared `adapter.ts` edits or land US2 first as planned.
- Polish documentation and package-guard tasks can run in parallel after US3.

---

## Notes

- `[P]` marks tasks that touch different files and do not depend on an incomplete task.
- Tests use deterministic fakes from `tests/helpers/deepseek.ts`; no real credentials or network calls are required.
- The temporary pill-text `detailText` from US1 is explicitly replaced by US2's exact breakdown formatter; do not ship the placeholder as final behavior.
- Existing foundation RPC, GUI components, settings, controller, dialog focus, and lifecycle behavior remain unchanged; if a test exposes a real defect, fix only the minimum integration point and preserve the foundation contracts.
- `specs/002-deepseek-balance-adapter/checklists/requirements.md` is a specification-quality artifact and must not be modified by implementation tasks.

---

## Phase 7: Convergence

- [X] T034 Add TSDoc to the exported DeepSeek constants, consumer-facing port fields, production catalog dependency fields, and adapter public properties so every exported API in `src/providers/deepseek/constants.ts`, `src/providers/deepseek/ports.ts`, `src/providers/deepseek/adapter.ts`, `src/providers/deepseek/index.ts`, and `src/providers/index.ts` documents its purpose and contract per Constitution IV (partial)
