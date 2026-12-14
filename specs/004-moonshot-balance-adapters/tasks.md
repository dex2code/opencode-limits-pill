---
description: "Task list for the Moonshot Balance Adapters"
---

# Tasks: Moonshot Balance Adapters

**Input**: Design documents from `/specs/004-moonshot-balance-adapters/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/moonshot-balance.md](./contracts/moonshot-balance.md), [quickstart.md](./quickstart.md)

**Tests**: Tests are included because the project constitution requires automated tests for every module's public contract and the specification's Independent Tests and Success Criteria (SC-001–SC-008) require simulated balance-response/credential/timeout tests. The specification does not mandate TDD; tasks are nevertheless ordered test-first within each phase.

**Organization**: Tasks are grouped by user story so each story has an independent implementation and validation checkpoint. One shared provider module (`src/providers/moonshot/`) is instantiated twice — once per platform — so every behavior task is parameterized over both `MoonshotPlatform` configurations instead of duplicated.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other tasks in the same batch (different files, no dependency on an incomplete task).
- **[Story]**: User story label (`US1`–`US3`); setup, foundational, and polish tasks have no story label.
- Every task names the exact repository path that it creates or changes.

## Path Conventions

Single package at the repository root: production code in `src/`, tests in `tests/`, build scripts in `scripts/`, feature documentation in `specs/004-moonshot-balance-adapters/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Define the new provider module's platform configurations, static data, port contract, and public entry scaffold without adding SDK, environment, or network code.

- [X] T001 [P] Create `src/providers/moonshot/constants.ts` with every provider-specific constant at module level: `MOONSHOT_BALANCE_TIMEOUT_MS = 10_000`; the two platform configurations `MOONSHOT_AI_GLOBAL` and `MOONSHOT_AI_CN` with `data-model.md` §1 `MoonshotPlatform.providerID` (`"moonshotai"` / `"moonshotai-cn"`), `MoonshotPlatform.displayName` (`"Moonshot AI"` / `"Moonshot AI (China)"`), `MoonshotPlatform.balanceUrl` (`https://api.moonshot.ai/v1/users/me/balance` / `https://api.moonshot.cn/v1/users/me/balance`), `MoonshotPlatform.currencyCode` (`USD` / `CNY`), and `MoonshotPlatform.currencySymbol` (`$` / `¥`); wire field names from `data-model.md` §2 (`code`, `data`, `data.available_balance`, `data.voucher_balance`, `data.cash_balance`); display labels (`Available balance:`, `Voucher balance:`, `Cash balance:`, `Sufficient for API calls: ` with `Yes`/`No`), `MOONSHOT_INSUFFICIENT_PILL = "Insufficient balance"`, line/block separators; and the five safe failure messages per platform with `<providerID>.<kind>` codes from `data-model.md` §6 (`credential_missing`, `credential_rejected`, `rate_limited`, `unavailable`, `unexpected_response`), per `contracts/moonshot-balance.md` §7.
- [X] T002 [P] Create `src/providers/moonshot/ports.ts` with the `MoonshotPlatform` shape (fields per `data-model.md` §1), `MoonshotCredentialSource` (`resolveApiKey(signal: AbortSignal): Promise<string | undefined>` per `data-model.md` §5 Moonshot Credential and `contracts/moonshot-balance.md` §3), `MoonshotFetchOptions`/`MoonshotFetchResponse`/`MoonshotFetch`, and `MoonshotAdapterDependencies` (`platform`, `credentials`, `fetch` per `contracts/moonshot-balance.md` §3); no OpenCode SDK, GUI, server, RPC imports, no `process.env`, no clock port (no relative times).
- [X] T003 Create the public entry scaffold `src/providers/moonshot/index.ts` re-exporting the platform configs, timeout constant, and port types from T001/T002 (the factory lands in T016); the module imports only `src/core` and its own files. (depends on T001, T002)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Deterministic test doubles, strict wire validation, the platform-aware safe error factory, and the fixed-endpoint HTTP client needed by every user story.

**Critical**: No user story work starts until this phase completes.

- [X] T004 [P] Add deterministic Moonshot test doubles in `tests/helpers/moonshot.ts`, parameterized by platform config: a scriptable transport recording URL/method/headers/signal and returning a scripted status/JSON, rejecting, or hanging while ignoring abort; a mutable fake `MoonshotCredentialSource` (per `data-model.md` §5 Moonshot Credential); and response builders for the documented example fixture (`code: 0`, `data.available_balance` `49.58894`, `data.voucher_balance` `46.58893`, `data.cash_balance` `3.00001` from `data-model.md` §2) plus variants: zero and negative available, negative cash with positive available, non-zero/missing/non-numeric `code`, non-object `data`, string/missing/non-finite figures, and unknown extra fields (`scode`, `status`).
- [X] T005 [P] Add failing strict wire-validation tests in `tests/unit/providers/moonshot/balance.test.ts` covering the `data-model.md` §2 rules: HTTP-200 payload with `code` `0` and the three figures decodes; any sign is valid for `data.available_balance`, `data.voucher_balance`, and `data.cash_balance`; `scode`, `status`, and unknown payload/`data` fields are ignored; a non-zero, missing, or non-numeric `code` fails; a non-object `data` fails; each figure must be a JSON number (a string figure fails) and finite; valid decode preserves reported values and order unchanged.
- [X] T006 [P] Implement safe Moonshot failure kinds and error factories in `src/providers/moonshot/errors.ts`: `MoonshotFailureKind`, `createMoonshotFailure(platform, kind)` throwing `ProviderAdapterError` with the platform's fixed message and stable `<providerID>.<kind>` code from `constants.ts` (`data-model.md` §6), plus `createAbortError()`; never attach raw provider causes, credentials, headers, or bodies, and never log. (depends on T001)
- [X] T007 [P] Implement the strict decode function `decodeMoonshotBalance(raw: unknown)` in `src/providers/moonshot/balance.ts` returning `MoonshotBalance | undefined`, enforcing every `data-model.md` §2 wire rule and producing `data-model.md` §3 `MoonshotBalance.availableBalance`, `MoonshotBalance.voucherBalance`, and `MoonshotBalance.cashBalance` carried exactly as reported (no derivation, no transformation); `undefined` maps to the unexpected-response failure. The client owns HTTP statuses and error mapping and MUST NOT duplicate this logic. (depends on T005)
- [X] T008 [P] Add failing HTTP client tests in `tests/unit/providers/moonshot/client.test.ts` for the exact request per platform (fixed `GET` to `data-model.md` §1 `MoonshotPlatform.balanceUrl`, `Authorization: Bearer <key>`, `Accept: application/json`, signal forwarding) and the classification matrix from `contracts/moonshot-balance.md` §7: HTTP 200 with `code` `0` → decoded balance; 401/403 → `credential_rejected`; 429 → `rate_limited`; 5xx/network failure/timeout-of-transport → `unavailable`; other non-200 → `unexpected_response`; unparseable or malformed 200 body → `unexpected_response`; assert no provider `settings.baseURL`/custom endpoint is consulted and no raw body/credential reaches errors or console output.
- [X] T009 [P] Implement the fixed-endpoint HTTP client `fetchMoonshotBalance` in `src/providers/moonshot/client.ts` using the injected `MoonshotFetch` port: issue the exact request from `constants.ts` for the instance's platform, classify HTTP statuses and transport failures through `src/providers/moonshot/errors.ts`, parse the 200 body as `unknown`, decode it with `decodeMoonshotBalance` from `src/providers/moonshot/balance.ts` and map `undefined` onto the unexpected-response error — without duplicating validation logic, forward cancellation to the transport signal, and never read provider `settings.baseURL` or log response data. (depends on T006, T007)

**Checkpoint**: Doubles, validation, safe errors, and the fixed-endpoint client are ready. User stories can start.

---

## Phase 3: User Story 1 — See the Moonshot prepaid balance in the pill (Priority: P1) 🎯 MVP

**Goal**: Register both production Moonshot adapters, show the platform's available balance (`$49.58894` / `¥49.58894`) — or exactly `Insufficient balance` when the reported available balance is ≤ 0 — for the official `moonshotai` and `moonshotai-cn` providers, preserve loaded/stale/refresh behavior, and hide every other provider (including the Kimi For Coding subscription providers) with no request.

**Independent Test**: Build the production catalog with fake credential/transport doubles and simulated balance responses covering sufficient and insufficient balances on both platforms; drive the existing controller/status pipeline and verify the exact per-platform pill text, the `Insufficient balance` boundary at available = 0, hiding of non-Moonshot providers with zero requests, and unchanged foundation refresh/stale behavior.

### Tests for User Story 1

- [X] T010 [P] [US1] Add failing Moonshot contract tests in `tests/contract/moonshot-adapter.test.ts`: run `runAdapterContractSuite` from `tests/contract/adapter-suite.ts` twice — once per platform instance built from the `tests/helpers/moonshot.ts` doubles with a fake secret — asserting single-line pill text, `ProviderAdapterError` on expected failure, abort handling, and secret non-leakage for each platform.
- [X] T011 [P] [US1] Add failing adapter tests in `tests/unit/providers/moonshot/adapter.test.ts`: pill `$49.58894` for the global platform fixture and `¥49.58894` for the China fixture from `data-model.md` §4; `Insufficient balance` for available `0` (loaded, not failed); per-retrieval credential resolution via `data-model.md` §5 `MoonshotCredentialSource.resolveApiKey` without caching, with a credential change applied on the next retrieval; each instance calls only its own platform's URL; caller abort rejecting as abort; a clearly temporary non-empty `detailText` placeholder (the pill text) until User Story 2 replaces it.
- [X] T012 [P] [US1] Add failing pill formatter tests in `tests/unit/providers/moonshot/format.test.ts` for `formatMoonshotPill`: exact `<symbol><available>` text per platform from `data-model.md` §3 `MoonshotBalance.availableBalance` rendered in shortest exact decimal form (`49.58894` verbatim, no `Intl`, no rounding, no grouping), `Insufficient balance` for available `0` and negative values, and a positive available shown even when `MoonshotBalance.cashBalance` is negative.
- [X] T013 [P] [US1] Update and add failing production-catalog/composition tests in `tests/unit/providers/production-catalog.test.ts` (catalog contains exactly `deepseek`, `zai-coding-plan`, `moonshotai`, `moonshotai-cn`; `ProductionAdapterDependencies` gains `moonshotAi` and `moonshotAiCn` fields; fixture adapter still excluded), `tests/unit/providers/extensibility.test.ts` (production factory builds all four adapters from injected dependencies), and `tests/unit/server/plugin.test.ts` (production entry exposes `opencode-limits-pill`; `listProviders` includes both Moonshot IDs; the injected factory wires each platform's credential resolver and fetch, and no clock).

### Implementation for User Story 1

- [X] T014 [US1] Implement pill formatting in `src/providers/moonshot/format.ts` (`formatMoonshotPill(balance, platform)`) producing `contracts/moonshot-balance.md` §6 `pillText` as `<MoonshotPlatform.currencySymbol><available>` from `data-model.md` §3 `MoonshotBalance.availableBalance`, or the `Insufficient balance` constant when `availableBalance <= 0`; amounts rendered in shortest exact decimal form without `Intl`, rounding, or grouping; keep the function pure and the sufficiency check the only derivation. (depends on T007, T012)
- [X] T015 [US1] Implement `MoonshotBalanceAdapter` in `src/providers/moonshot/adapter.ts` with `providerID` taken from `data-model.md` §1 `MoonshotPlatform.providerID`: resolve `data-model.md` §5 `MoonshotCredentialSource.resolveApiKey` on every retrieval (missing key → the platform's `credential_missing` failure), call the client, return the pill text plus the temporary non-empty `detailText` placeholder; honor caller cancellation; no cache, retries, or persistent state. (depends on T009, T014)
- [X] T016 [US1] Implement `createMoonshotBalanceAdapter(platform, dependencies)` and finalize the public exports in `src/providers/moonshot/index.ts`, keeping the module dependent only on `src/core` and its own files. (depends on T003, T015)
- [X] T017 [US1] Register both adapters in the production catalog `src/providers/index.ts`: add `moonshotAi: MoonshotAdapterDependencies` and `moonshotAiCn: MoonshotAdapterDependencies` to `ProductionAdapterDependencies` and return `[deepseek, zaiCodingPlan, moonshotAi, moonshotAiCn]`, instantiating the shared factory with `MOONSHOT_AI_GLOBAL` and `MOONSHOT_AI_CN`. (depends on T016)
- [X] T018 [US1] Wire the production server composition in `src/server/index.ts`: inject for each Moonshot adapter `resolveOpenCodeApiKey(ctx, <platform providerID>, signal)` (existing resolver, unchanged) and `globalThis.fetch`; keep the DeepSeek and Z.AI injections intact. (depends on T017)

**Checkpoint**: User Story 1 is independently functional and is the MVP. Both pills show the platform's available balance or the insufficient label, refresh and stale safely, hide other providers, and the catalog registers four adapters.

---

## Phase 4: User Story 2 — Review the balance breakdown in the modal (Priority: P2)

**Goal**: Show the exact per-platform modal breakdown — currency heading, available/voucher/cash lines (negative cash rendered `-$2.5`), and one `Sufficient for API calls: Yes|No` line — replacing the temporary detail placeholder, without changing any fixed GUI titles or behavior.

**Independent Test**: With simulated balance responses on both platforms, activate the loaded, insufficient, negative-cash, stale, and failed states and verify the exact modal text (heading `USD`/`CNY`, the three labels, full-precision amounts, sufficiency line), stale retention with the refresh error and last-successful-update note, in-place refresh updates, and safe failed-modal content.

### Tests for User Story 2

- [X] T019 [P] [US2] Add failing details format tests in `tests/unit/providers/moonshot/format.test.ts` for `formatMoonshotDetails`: the exact block per `data-model.md` §4 — `<MoonshotPlatform.currencyCode>` heading (`USD`/`CNY`), the labelled lines `Available balance:`/`Voucher balance:`/`Cash balance:` from `data-model.md` §3 `MoonshotBalance.availableBalance`, `MoonshotBalance.voucherBalance`, and `MoonshotBalance.cashBalance`, one blank line, exactly one final `Sufficient for API calls: Yes|No` line derived from `availableBalance > 0`; full-precision amounts (`46.58893`, `3.00001` verbatim), negative cash rendered `-$2.5` (minus before the symbol), no trailing newline; the China platform never renders the global currency and vice versa; the failed/stale modal behavior of the existing dialog is untouched.

### Implementation for User Story 2

- [X] T020 [US2] Implement details formatting in `src/providers/moonshot/format.ts` (`formatMoonshotDetails(balance, platform)`): enforce the `data-model.md` §4 Display rules over `data-model.md` §3 `MoonshotBalance.availableBalance`, `MoonshotBalance.voucherBalance`, and `MoonshotBalance.cashBalance` — pure string formatting, no `Intl`, no rounding, negative amounts with `-` before `MoonshotPlatform.currencySymbol`, sufficiency derived only from `availableBalance > 0`. (depends on T007, T019)
- [X] T021 [US2] Wire the full payload in `src/providers/moonshot/adapter.ts`: set `detailText` from `formatMoonshotDetails`, replacing the User Story 1 temporary placeholder, satisfying `contracts/moonshot-balance.md` §6 without changing `pillText`, titles, or state behavior. (depends on T015, T020)

**Checkpoint**: User Story 2 is functional; every openable state shows the exact per-platform breakdown with the sufficiency line, and no fixed GUI behavior changed.

---

## Phase 5: User Story 3 — Use Moonshot credentials safely and diagnose failures (Priority: P3)

**Goal**: Guarantee per-retrieval active credential use with strict platform isolation, the hard 10-second bound and cancellation behavior, exact actionable safe failure messages per platform for every failure mode, and no leakage of credentials, headers, raw payloads, or transport errors.

**Independent Test**: With fake credential/transport doubles and fake timers, exercise missing credential, HTTP 401/403 (incl. cross-platform key rejection), 429, 5xx, network failure, malformed response, hung request ignoring abort, caller abort, and credential changes — on both platforms; verify exact messages/codes, failed/stale behavior, the 10-second bound, platform isolation (a global key never reaches the China URL and vice versa), and zero leakage in results, UI, logs, and RPC JSON.

### Tests for User Story 3

- [X] T022 [P] [US3] Add failing adapter failure/timeout/security tests in `tests/unit/providers/moonshot/adapter-failures.test.ts`, parameterized over both platforms: exact messages/codes from `data-model.md` §6 for missing key (`Moonshot AI ...` / `Moonshot AI (China) ...` display names), HTTP 401/403, 429, 5xx, other status, malformed data, and network failure; 10-second whole-retrieval timeout with fake timers including a transport that ignores abort; caller abort before/during retrieval rejecting as abort; timer/listener cleanup; credential change/removal applied on the next retrieval via `data-model.md` §5 `MoonshotCredentialSource.resolveApiKey`; no retries/cache; no API key, authorization header, raw body, or transport/parse text in errors or console spies.
- [X] T023 [P] [US3] Add failing production status/isolation integration tests in `tests/unit/providers/moonshot/status-integration.test.ts`: wire the production catalog/`StatusService`/RPC handler with a fake plugin context and transport doubles; verify each failure maps to the exact safe message and failed/stale state, `Insufficient balance` (available ≤ 0) flows end-to-end as a loaded state, platform isolation holds structurally (the global instance sends its key only to the global URL with `$`/`USD` display, the China instance only to the China URL with `¥`/`CNY`), non-Moonshot providers — including `kimi-code-plan-global`, `kimi-code-plan-cn`, `deepseek`, `zai-coding-plan` — stay hidden with zero Moonshot fetches, and no credential/header/raw body appears in RPC JSON, pill, modal, or console output.

### Implementation for User Story 3

- [X] T024 [US3] Implement the 10-second whole-retrieval timeout and cancellation guard in `src/providers/moonshot/adapter.ts`: an internal `AbortController` linked to the caller signal, a request-scoped timer racing the whole retrieval (credential resolution via `data-model.md` §5 `MoonshotCredentialSource.resolveApiKey`, transport, parse, validation, formatting) even when the transport ignores abort, the platform's unavailable `ProviderAdapterError` on timeout, abort-error propagation on caller abort, and `finally` cleanup with no retries or cache. (depends on T022)
- [X] T025 [US3] Harden failure mapping and leak prevention across `src/providers/moonshot/client.ts`, `src/providers/moonshot/adapter.ts`, and `src/providers/moonshot/errors.ts` to satisfy `data-model.md` §6: exact fixed per-platform messages/codes, no raw causes attached or logged, no retry/cache, caller-abort propagation; verify the production bindings in `src/server/index.ts` (per-platform credential resolver, runtime fetch) and fix any T022/T023 failures. (depends on T022, T023, T024)

**Checkpoint**: User Story 3 is functional; credentials resolve safely per retrieval with strict platform isolation, the 10-second bound holds, and every failure mode produces the exact safe message without leaks.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, package-content guard, validation evidence, and constitution/contract review across all stories.

- [X] T026 [P] Update `README.md`, `README.ru.md`, and `src/providers/README.md` to describe the built-in Moonshot adapters: the two official pay-as-you-go providers (`moonshotai` global / `moonshotai-cn` China), per-platform fixed balance endpoints and Bearer authorization, JSON-number amounts with shortest exact rendering, the documented insufficiency boundary (`available ≤ 0` → `Insufficient balance`), platform key isolation, the five per-platform safe failure messages, the production catalog with four adapters, and updated "Add a provider" guidance; remove any stale wording.
- [X] T027 [P] Update `scripts/check-package.ts` to allow `src/providers/moonshot/**` (required files: `index.ts`, `adapter.ts`) while continuing to reject `tests/`, `specs/`, `scripts/`, `.specify/`, fixtures, and unexpected production adapters, and update the package-guard expectations in `tests/unit/providers/production-catalog.test.ts`.
- [X] T028 Run `bun run verify` and `bun run pack:check`; resolve typecheck, Biome, dependency-cruiser, test, build, and package-content failures; record the observed automated validation results in `specs/004-moonshot-balance-adapters/quickstart.md`.
- [X] T029 Run the optional live validation in `specs/004-moonshot-balance-adapters/quickstart.md` only if valid prepaid keys for the target platform(s) are already configured; verify the pill, modal breakdown, cross-platform 401 isolation, and absence of secrets in UI/logs without copying credentials anywhere; record whether it was performed or skipped in `specs/004-moonshot-balance-adapters/quickstart.md`.
- [X] T030 Review `src/` and feature documentation against the constitution and `specs/004-moonshot-balance-adapters/contracts/moonshot-balance.md`: confirm `src/providers/moonshot/` imports only `src/core` and its own files (no OpenCode SDK, GUI, server, RPC, or `process.env`), no clock/environment access, no secrets/raw provider output logged, production catalog/tests/docs are consistent, and `specs/004-moonshot-balance-adapters/checklists/requirements.md` remains untouched; fix any violations without weakening the contracts.
- [X] T031 [P] Add TSDoc to the exported platform configs, constants, consumer-facing port fields, production catalog dependency fields, and adapter public properties so every exported API in `src/providers/moonshot/constants.ts`, `src/providers/moonshot/ports.ts`, `src/providers/moonshot/adapter.ts`, `src/providers/moonshot/index.ts`, and `src/providers/index.ts` documents its purpose and contract per Constitution IV.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately; T001/T002 are parallel, T003 fixes the module contract.
- **Foundational (Phase 2)**: Depends on Setup; T004–T009 block every user story.
- **User Story 1 (Phase 3)**: Depends on Foundational; no dependency on US2/US3.
- **User Story 2 (Phase 4)**: Depends on the details formatter (T019/T020) and the US1 adapter (T015); T021 serializes on `adapter.ts` after US1 lands.
- **User Story 3 (Phase 5)**: Depends on US1/US2 for the complete adapter and payload pipeline; T024/T025 serialize on `adapter.ts` after T021 lands.
- **Polish (Phase 6)**: Depends on all desired user stories.

### User Story Dependencies

- **US1 (P1)**: MVP; deliver after Foundational.
- **US2 (P2)**: Pure formatter tests/implementation (T019/T020) can start after Foundational; the adapter wiring (T021) depends on US1's adapter.
- **US3 (P3)**: Validates and hardens the completed pipeline; serialize shared `adapter.ts` edits after US2 lands (T021 before T024/T025).

### Within Each User Story

- Tests are written and fail before the corresponding implementation.
- Validation and pure formatting precede adapter/client wiring.
- Provider module implementation precedes production catalog and server composition.
- The story validation checkpoint runs before moving to the next priority.

### Parallel Opportunities

- Setup: T001 and T002 in parallel; T003 follows.
- Foundational: T004/T005/T006/T007/T008 in parallel; T009 follows T006+T007.
- US1: T010/T011/T012/T013 are parallel test tasks; T014 precedes T015; T015→T016→T017→T018 are sequential.
- US2: T019 is a standalone test task; T020 follows it; T021 serializes on the adapter.
- US3: T022/T023 are parallel test tasks; T024 follows T022; T025 is the hardening gate.
- Polish: T026/T027/T031 are parallel; T028–T030 are final gates/review.

### Parallel Example: User Story 1

```bash
# Write the four failing test groups together:
Task: "Add contract tests in tests/contract/moonshot-adapter.test.ts (both platforms)"
Task: "Add adapter tests in tests/unit/providers/moonshot/adapter.test.ts"
Task: "Add pill formatter tests in tests/unit/providers/moonshot/format.test.ts"
Task: "Update catalog/composition tests in tests/unit/providers/production-catalog.test.ts, tests/unit/providers/extensibility.test.ts, tests/unit/server/plugin.test.ts"
```

### Parallel Example: User Story 3

```bash
# Write the failing failure/timeout/security test groups together:
Task: "Add adapter failure, timeout, abort, and leak tests in tests/unit/providers/moonshot/adapter-failures.test.ts"
Task: "Add production status/isolation integration tests in tests/unit/providers/moonshot/status-integration.test.ts"
```

---

## Data-Model Field Coverage

Every constrained field in `data-model.md` is cited by at least one implementing task.

| Constrained field | Implementing task(s) |
|-------------------|----------------------|
| §1 `MoonshotPlatform.providerID` | T001, T015, T017, T018 |
| §1 `MoonshotPlatform.displayName` | T001, T006, T022 |
| §1 `MoonshotPlatform.balanceUrl` | T001, T008, T009 |
| §1 `MoonshotPlatform.currencyCode` | T001, T019, T020 |
| §1 `MoonshotPlatform.currencySymbol` | T001, T012, T014, T019, T020 |
| §2 `code` | T001, T005, T007 |
| §2 `data` | T001, T005, T007 |
| §2 `data.available_balance` | T001, T004, T005, T007 |
| §2 `data.voucher_balance` | T001, T004, T005, T007 |
| §2 `data.cash_balance` | T001, T004, T005, T007 |
| §3 `MoonshotBalance.availableBalance` | T007, T012, T014, T019, T020 |
| §3 `MoonshotBalance.voucherBalance` | T007, T019, T020 |
| §3 `MoonshotBalance.cashBalance` | T007, T012, T019, T020 |
| §5 `MoonshotCredentialSource.resolveApiKey` (Moonshot Credential) | T002, T011, T015, T022, T024 |
| §6 failure kinds/messages/codes (`credential_missing`, `credential_rejected`, `rate_limited`, `unavailable`, `unexpected_response`) | T001, T006, T008, T022, T025 |

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Setup (T001–T003).
2. Complete Foundational (T004–T009).
3. Complete User Story 1 (T010–T018).
4. Stop and validate US1 with fake credential/transport doubles and the US1 scenarios in `quickstart.md`.
5. Demo both platforms' pill amounts, the insufficient boundary, refresh/stale/hiding behavior before adding the modal breakdown or hardening diagnostics.
6. A live-usable MVP additionally requires the 10-second guard from US3 (FR-003/SC-007): the US1 checkpoint is safe on doubles, but do not point the production adapters at the real endpoints until T024 lands.

### Incremental Delivery

1. Setup + Foundational → doubles, validation, errors, client ready.
2. US1 → both adapters, catalog, composition, pill behavior → validate → MVP.
3. US2 → exact modal breakdown with sufficiency line → validate.
4. US3 → 10-second bound, platform isolation, credential hardening, failure diagnostics and leak checks → validate.
5. Polish → documentation, package guard, automated verification, optional live check, constitution review, TSDoc.

### Parallel Team Strategy

- One developer owns the provider module pipeline in Foundational (T004–T009) because doubles, validation, errors, and the client share types.
- After Foundational, US1 test tasks can be split; implementation tasks T014–T018 should be serialized because they edit related provider/catalog/server entry files.
- US2's pure formatter (T019/T020) touches only `format.test.ts`/`format.ts` and can proceed in parallel with late US1 work if staffed; T021 serializes on the adapter.
- US3 edits `adapter.ts` after US2 lands; keep T021 → T024/T025 ordered.
- Polish documentation and package-guard tasks can run in parallel after US3.

---

## Notes

- `[P]` marks tasks that touch different files and do not depend on an incomplete task.
- Tests use deterministic fakes from `tests/helpers/moonshot.ts`, parameterized over both platform configs; no real credentials, network calls, or wall-clock reads are required.
- One shared module, two instances: behavior tasks are written once and parameterized by `MoonshotPlatform`; only `src/providers/index.ts` and `src/server/index.ts` know that there are two instances.
- The temporary pill-text `detailText` from US1 is explicitly replaced by US2's exact breakdown; do not ship the placeholder as final behavior.
- The sufficiency check (`availableBalance > 0`) is the only derived value (FR-006, research R4); everything else displays as reported.
- Amounts are JSON numbers: validation requires finite numbers (strings fail, unlike DeepSeek), and rendering uses the language's shortest exact decimal conversion without `Intl`, rounding, or grouping (research R2).
- Existing foundation RPC methods, GUI components, settings, controller, dialog focus, and lifecycle behavior remain unchanged; this feature needs no payload/schema changes (research R7), unlike feature 003.
- The DeepSeek (`src/providers/deepseek/`) and Z.AI (`src/providers/zai-coding-plan/`) adapters are untouched except where the production catalog/composition files register all adapters.
- `specs/004-moonshot-balance-adapters/checklists/requirements.md` is a specification-quality artifact and must not be modified by implementation tasks.
