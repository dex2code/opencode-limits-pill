---
description: "Task list for the Z.AI Coding Plan adapter"
---

# Tasks: Z.AI Coding Plan Adapter

**Input**: Design documents from `/specs/003-zai-coding-plan-adapter/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/zai-coding-plan-usage.md](./contracts/zai-coding-plan-usage.md), [quickstart.md](./quickstart.md)

**Tests**: Tests are included because the project constitution requires automated tests for every module's public contract and the specification's Independent Tests and Success Criteria require simulated quota response/credential/clock tests. The specification does not mandate TDD; tasks are nevertheless ordered test-first within each phase.

**Organization**: Tasks are grouped by user story so each story has an independent implementation and validation checkpoint.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other tasks in the same batch (different files, no dependency on an incomplete task).
- **[Story]**: User story label (`US1`–`US3`); setup, foundational, and polish tasks have no story label.
- Every task names the exact repository path that it creates or changes.

## Path Conventions

Single package at the repository root: production code in `src/`, tests in `tests/`, build scripts in `scripts/`, feature documentation in `specs/003-zai-coding-plan-adapter/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Define the new provider module's static data, port contract, and public entry scaffold without adding SDK, environment, or network code.

- [x] T001 [P] Create `src/providers/zai-coding-plan/constants.ts` with every provider-specific constant: `ZAI_CODING_PLAN_PROVIDER_ID = "zai-coding-plan"`, `ZAI_CODING_PLAN_USAGE_TIMEOUT_MS = 10_000`, endpoint URL/method (`GET https://api.z.ai/api/monitor/usage/quota/limit`), header names/values (raw-key `Authorization`, `Accept-Language: en-US,en`, `Content-Type: application/json`), envelope field names and codes (success flag, success code 200, key-rejection 1000, plan-less 1113), entry type `CREDIT_LIMIT`, window pairs `{unit: 3, number: 5}` and `{unit: 6, number: 1}`, tier map (`lite`→`Lite`, `pro`→`Pro`, `max`→`Max`), display labels (`5-hour window`, `Weekly window`, `Used:`, `Resets in`, `Resets:`, `5h usage:`), and the six safe failure messages with `zai-coding-plan.*` codes from `contracts/zai-coding-plan-usage.md` §7; constants live at module level, not in function bodies.
- [x] T002 [P] Create `src/providers/zai-coding-plan/ports.ts` with `ZaiCodingPlanCredentialSource` (`resolveApiKey(signal: AbortSignal): Promise<string | undefined>` per `data-model.md` `ZaiCodingPlanCredentialSource.resolveApiKey`), `ZaiCodingPlanFetchOptions`/`ZaiCodingPlanFetchResponse`/`ZaiCodingPlanFetch`, `ZaiCodingPlanClock` (`() => number`, epoch ms, per `data-model.md` Clock model), and `ZaiCodingPlanAdapterDependencies` (`credentials`, `fetch`, `clock`); no OpenCode SDK, GUI, server, RPC imports, no `process.env`.
- [x] T003 Create the public entry scaffold `src/providers/zai-coding-plan/index.ts` re-exporting the constants and port types from T001/T002 (the factory lands in T015); the module imports only `src/core` and its own files. (depends on T001, T002)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Deterministic test doubles, envelope/entry validation, safe error factory, and the envelope-first HTTP client needed by every user story.

**Critical**: No user story work starts until this phase completes.

- [x] T004 [P] Add deterministic Z.AI Coding Plan test doubles in `tests/helpers/zai-coding-plan.ts`: a scriptable transport recording URL/method/headers/signal and returning scripted status/JSON, rejecting, or hanging while ignoring abort; a mutable fake `ZaiCodingPlanCredentialSource`; a fixed fake `ZaiCodingPlanClock`; and response builders for the live-shape fixture (tier `lite`, both windows: 98/2000/4%, reset in 2h 15m; 1757/10000/17%, reset in 3d 5h 18m), an only-5h fixture, and parameterized variants for the malformed envelope/entry cases.
- [x] T005 [P] Add failing strict envelope/entry validation tests in `tests/unit/providers/zai-coding-plan/usage.test.ts` covering: envelope `success !== true` or `code !== 200` rejected with the right failure kind; code 1000 → key-rejection kind, 1113 → no-plan kind, other failed-envelope codes → unexpected; `data` shape rules; `data-model.md` `data.level` optional string preserved raw (unknown/absent tier kept); `data-model.md` `data.limits` non-empty; `data-model.md` `limits[].type` recognizes only `CREDIT_LIMIT` (legacy `TOKENS_LIMIT`/`TIME_LIMIT` and unknown kinds ignored); `data-model.md` `limits[].unit` + `limits[].number` select exactly `{3,5}`/`{6,1}`; missing 5-hour window, duplicated 5-hour or weekly window, and a damaged weekly entry (any missing/non-numeric/negative of `data-model.md` `limits[].usage`, `limits[].currentValue`, `limits[].remaining`, `limits[].percentage`, `limits[].nextResetTime`) fail the whole decode; out-of-range values (percentage > 100, used > allowance) and fractional percentages decode and display as reported; unknown entry fields ignored; valid decode produces both windows plus the raw tier.
- [x] T006 [P] Implement safe Z.AI Coding Plan failure kinds and error factories in `src/providers/zai-coding-plan/errors.ts`: `ZaiCodingPlanFailureKind`, `createZaiCodingPlanFailure(kind)` throwing `ProviderAdapterError` with the fixed message and stable code from `constants.ts`, enforcing `data-model.md` `ErrorDetail.message` and `ErrorDetail.code`, plus `createAbortError()`; never attach raw provider causes, credentials, headers, bodies, or provider `msg`, and never log.
- [x] T007 [P] Implement the total envelope/entry decode function `decodeZaiCodingPlanUsage(raw: unknown)` in `src/providers/zai-coding-plan/usage.ts`, returning a discriminated result `{ kind: "usage"; usage: ZaiCodingPlanUsage } | { kind: "failure"; failure: ZaiCodingPlanFailureKind }` where the failure kind is `credential_rejected` for envelope code 1000, `no_plan` for code 1113, and `unexpected` for every other envelope/validation problem: first classify the envelope (`success`/`code` per `data-model.md` Envelope rules), then enforce every wire rule for `data-model.md` `data.level`, `data.limits`, `limits[].type`, `limits[].unit`, `limits[].number`, `limits[].usage`, `limits[].currentValue`, `limits[].remaining`, `limits[].percentage`, and `limits[].nextResetTime`, and produce `data-model.md` `ZaiCodingPlanUsage.tier`, `ZaiCodingPlanUsage.fiveHourWindow`, `ZaiCodingPlanUsage.weeklyWindow`, `ZaiCodingPlanWindowUsage.allowanceCredits`, `ZaiCodingPlanWindowUsage.usedCredits`, `ZaiCodingPlanWindowUsage.remainingCredits`, `ZaiCodingPlanWindowUsage.usedPercentage`, `ZaiCodingPlanWindowUsage.nextResetAt`; map wire names (`usage`→`allowanceCredits`, `currentValue`→`usedCredits`, `nextResetTime`→`nextResetAt`) without transforming values. The client owns HTTP statuses and error mapping and MUST NOT duplicate this envelope logic.
- [x] T008 [P] Add failing HTTP client tests in `tests/unit/providers/zai-coding-plan/client.test.ts` for the exact request (fixed `GET https://api.z.ai/api/monitor/usage/quota/limit`, raw-key `Authorization` without `Bearer`, `Accept-Language: en-US,en`, `Content-Type: application/json`, signal forwarding) and the envelope-first classification matrix from `contracts/zai-coding-plan-usage.md` §4: HTTP 401/403 → rejected-key, 429 → rate-limit, 5xx/network/timeout-of-transport → unavailable, other non-200 → unexpected, HTTP 200 with `success:true`+`code:200` → decoded usage, HTTP 200 with code 1000 → rejected-key, code 1113 → no-plan, other `success:false` codes or missing envelope → unexpected, unparseable 200 JSON → unexpected; assert the provider `msg` (including the observed Chinese text) never appears in errors or console output, and no custom endpoint/`settings.baseURL` is consulted. These are end-to-end client tests; the pure envelope mapping itself is unit-tested in T005, so this task asserts wiring, not duplication.
- [x] T009 [P] Implement the fixed-endpoint HTTP client in `src/providers/zai-coding-plan/client.ts` using the injected `ZaiCodingPlanFetch` port: issue the exact request from `constants.ts`, classify HTTP statuses and transport failures through `src/providers/zai-coding-plan/errors.ts`, parse the 200 body as `unknown`, decode it with `decodeZaiCodingPlanUsage` from `src/providers/zai-coding-plan/usage.ts` and map its failure kinds (`credential_rejected`, `no_plan`, `unexpected`) onto the corresponding `ProviderAdapterError`s — without duplicating envelope logic, forward cancellation to the transport signal, and never read provider `settings.baseURL`/custom endpoints or log response data. (depends on T006, T007)

**Checkpoint**: Doubles, validation, safe errors, and the envelope-first client are ready. User stories can start.

---

## Phase 3: User Story 1 — See the 5-hour window usage in the pill (Priority: P1) — MVP

**Goal**: Register the production Z.AI Coding Plan adapter, show `5h usage: <N>%` from the 5-hour window for the official `zai-coding-plan` provider, preserve loaded/stale/refresh behavior, and hide every other provider (including pay-as-you-go `zai`) with no request.

**Independent Test**: Build the production catalog with fake credential/transport doubles and simulated quota responses covering 0%/low/high/100% and fractional percentages, with and without a weekly entry; drive the existing controller/status pipeline and verify the exact pill text, hiding of non-`zai-coding-plan` providers with zero requests, and unchanged foundation refresh/stale behavior.

### Tests for User Story 1

- [x] T010 [P] [US1] Add failing Z.AI Coding Plan adapter and contract tests in `tests/contract/zai-coding-plan-adapter.test.ts` (reuse `runAdapterContractSuite` from `tests/contract/adapter-suite.ts` with the doubles from `tests/helpers/zai-coding-plan.ts` and a fake secret) and `tests/unit/providers/zai-coding-plan/adapter.test.ts`: pill `5h usage: 4%` for the live-shape fixture, `5h usage: 0%` and `5h usage: 100%` variants, weekly-exhausted fixture still showing the 5-hour percentage, fractional `5h usage: 4.5%`, per-retrieval credential resolution without caching, and caller abort rejecting as abort.
- [x] T011 [P] [US1] Add failing pill formatter tests in `tests/unit/providers/zai-coding-plan/format.test.ts` for `formatZaiCodingPlanPill`: exact `5h usage: <pct>%` text for integer/fractional/zero/100 percentages, values taken as reported from `data-model.md` `ZaiCodingPlanWindowUsage.usedPercentage`, and no weekly/credits/reset/tier text in the pill.
- [x] T012 [P] [US1] Update and add failing production-catalog/composition tests in `tests/unit/providers/production-catalog.test.ts` (catalog contains exactly `deepseek` and `zai-coding-plan`; `ProductionAdapterDependencies` has both fields; fixture adapter still excluded), `tests/unit/providers/extensibility.test.ts` (production factory builds both adapters from injected dependencies), and `tests/unit/server/plugin.test.ts` (production entry exposes `opencode-limits-pill`; `listProviders` includes `zai-coding-plan`; the injected factory wires credentials, fetch, and clock for both adapters).

### Implementation for User Story 1

- [x] T013 [US1] Implement pill formatting in `src/providers/zai-coding-plan/format.ts` (`formatZaiCodingPlanPill(usage)`) producing `data-model.md` `ProviderStatusPayload.pillText` as `5h usage: <pct>%` from `data-model.md` `ZaiCodingPlanUsage.fiveHourWindow` and `ZaiCodingPlanWindowUsage.usedPercentage`, converting the number as reported (no `Intl`, no rounding); keep the function pure. (depends on T007)
- [x] T014 [US1] Implement `ZaiCodingPlanUsageAdapter` in `src/providers/zai-coding-plan/adapter.ts` with `providerID = "zai-coding-plan"`: resolve `data-model.md` `ZaiCodingPlanCredentialSource.resolveApiKey` on every retrieval (missing key → the credential_missing failure), read `data-model.md` `ZaiCodingPlanClock` once, call the client, and return `pillText` plus a clearly temporary non-empty `detailText` (the pill text) as the foundation payload placeholder until User Story 2 replaces it; honor caller cancellation; no cache, retries, or persistent state. (depends on T009, T013)
- [x] T015 [US1] Implement `createZaiCodingPlanAdapter(dependencies)` and finalize the public exports in `src/providers/zai-coding-plan/index.ts`, keeping the module dependent only on `src/core` and its own files. (depends on T003, T014)
- [x] T016 [US1] Register the adapter in the production catalog `src/providers/index.ts`: add `zaiCodingPlan: ZaiCodingPlanAdapterDependencies` to `ProductionAdapterDependencies` and return `[deepseek, zaiCodingPlan]` adapters. (depends on T015)
- [x] T017 [US1] Wire the production server composition in `src/server/index.ts`: inject for the new adapter `resolveOpenCodeApiKey(ctx, ZAI_CODING_PLAN_PROVIDER_ID, signal)` (existing resolver, unchanged), `globalThis.fetch`, and `clock: () => Date.now()`; keep the DeepSeek injection intact. (depends on T016)

**Checkpoint**: User Story 1 is independently functional and is the MVP. The pill shows the 5-hour usage, refreshes, goes stale safely, hides other providers, and both adapters are registered.

---

## Phase 4: User Story 2 — Review the subscription name and window usage in the modal (Priority: P2)

**Goal**: Show the tier-derived subscription name as the loaded/stale modal title and the exact 5-hour/weekly window blocks in the modal body via the optional `detailTitle` payload extension, without changing failed titles or any other fixed GUI behavior.

**Independent Test**: With simulated quota responses and the fixed fake clock, activate the loaded, weekly-absent, stale, and failed states and verify the exact title (`GLM Coding Plan Lite|Pro|Max` / `GLM Coding Plan`), block layout, labels, thousands grouping, percentage placement, relative/absolute reset lines, stale title retention, in-place refresh updates, and safe failed-modal content.

### Tests for User Story 2

- [x] T018 [P] [US2] Add failing `detailTitle` pipeline tests: payload validation and result decoding in `tests/unit/core/provider-status.test.ts` (absent title accepted; valid title carried; empty/multiline/non-string title invalid at validation and decode, per `contracts/zai-coding-plan-usage.md` §8), state transitions in `tests/unit/core/subscription-controller.test.ts` (`loaded` copies the title, failure preserves it into `stale`, `failed`/`retrieving` unaffected), StatusService projection in `tests/unit/server/status-service.test.ts` (loaded result includes the validated title; absent stays absent), and RPC schema acceptance in `tests/unit/server/plugin.test.ts` plus `tests/unit/gui/status-client.test.ts` (the optional `detailTitle` property passes through `src/rpc.ts` output without breaking `additionalProperties: false` decoding).
- [x] T019 [P] [US2] Add failing dialog title tests in `tests/unit/gui/dialog-lifecycle.test.ts`: loaded and stale dialogs render `state.detailTitle` when present, fall back to the existing `dialog.loaded.title`/`dialog.stale.title` copy when absent, and the `failed` title and all other fixed strings remain unchanged.
- [x] T020 [P] [US2] Add failing title/details format tests in `tests/unit/providers/zai-coding-plan/format.test.ts` with fixed `nowMs` values (formatting is pure; the clock port is the adapter's concern): `formatZaiCodingPlanDetailTitle` mapping `data-model.md` `ZaiCodingPlanUsage.tier` (`lite`/`pro`/`max` → `GLM Coding Plan Lite|Pro|Max`; unknown/absent → `GLM Coding Plan`), and `formatZaiCodingPlanDetails` producing the exact blocks per `data-model.md` Display model — headings, `Used: <used> / <allowance> credits (<percentage>%)` with integer-comma grouping (`2,000`, `10,000`, `1,234,567`; fractional parts preserved), reset lines `Resets in 2h 15m (...)`, `Resets in 3d 5h 18m (...)`, `Resets in 45m (...)`, zero-leading-unit omission, elapsed/<1-minute → `Resets: <YYYY-MM-DD HH:mm> UTC`, UTC zero-padded instants, one blank line between blocks, no trailing newline, weekly block omitted when absent.
- [x] T021 [P] [US2] Add failing modal behavior tests in `tests/unit/providers/zai-coding-plan/modal-behavior.test.ts` using the existing `DetailsDialog`/controller helpers: loaded modal shows title + both blocks (or 5h only without a weekly entry, still loaded), stale modal keeps the last successful title and breakdown with the refresh error and existing last-successful-update note, an open modal updates in place on successful refresh, a failed modal shows the applicable safe message, and non-`zai-coding-plan` behavior of the dialog is unchanged.

### Implementation for User Story 2

- [x] T022 [US2] Implement the `detailTitle` contract in core: add `detailTitle?: string` to `ProviderStatusPayload` with pillText-equivalent validation in `src/core/provider-adapter.ts`, carry it in the `loaded` `ProviderStatusResult` and decoder in `src/core/provider-status.ts`, and add it to the `loaded`/`stale` `SubscriptionState` variants with `applyFetchSuccess` copying and `applyFetchFailure` preserving it in `src/core/subscription-state.ts` and the controller pass-through in `src/core/subscription-controller.ts` (`exactOptionalPropertyTypes`-safe: absent stays absent). (depends on T018)
- [x] T023 [US2] Project the title server-side: include the validated `detailTitle` in loaded results in `src/server/status-service.ts` and declare the optional `detailTitle: { type: "string", minLength: 1 }` property in the `fetchStatus` output schema in `src/rpc.ts` (required by `additionalProperties: false`; `required` unchanged). (depends on T018)
- [x] T024 [US2] Prefer the payload title in `src/gui/dialog.tsx`: `loaded`/`stale` titles render `state.detailTitle` when present, else the existing copy keys; `failed` and all other fixed strings unchanged. (depends on T019)
- [x] T025 [US2] Implement title and details formatting in `src/providers/zai-coding-plan/format.ts` (`formatZaiCodingPlanDetailTitle`, `formatZaiCodingPlanDetails(usage, nowMs)`): enforce `data-model.md` `ZaiCodingPlanUsage.tier`, `ZaiCodingPlanWindowUsage.allowanceCredits`, `ZaiCodingPlanWindowUsage.usedCredits`, `ZaiCodingPlanWindowUsage.usedPercentage`, `ZaiCodingPlanWindowUsage.nextResetAt` and the Display model rules — pure string formatting, no `Intl`, UTC via `Date` getters, both blocks from the same `nowMs`. (depends on T020)
- [x] T026 [US2] Wire the full payload in `src/providers/zai-coding-plan/adapter.ts`: set `detailTitle` from the tier map and `detailText` from `formatZaiCodingPlanDetails`, replacing the User Story 1 temporary detail text, satisfying `data-model.md` `ProviderStatusPayload.detailTitle` and `ProviderStatusPayload.detailText` without changing `pillText` or state behavior. (depends on T021, T022, T024, T025)

**Checkpoint**: User Story 2 is functional; every openable state shows the subscription-name title and exact window breakdown, and adapters without a title keep the existing generic titles.

---

## Phase 5: User Story 3 — Use Coding Plan credentials safely and diagnose failures (Priority: P3)

**Goal**: Guarantee per-retrieval active credential use, the hard 10-second bound and cancellation behavior, exact actionable safe failure messages for every failure mode (including envelope-inside-HTTP-200 rejections), and no leakage of credentials, headers, raw payloads, provider `msg`, or transport errors.

**Independent Test**: With fake credential/transport doubles and fake timers, exercise missing credential, envelope 1000/1113/unknown failures, HTTP 401/403/429/5xx, network failure, malformed response, hung request ignoring abort, caller abort, and credential changes; verify exact messages/codes, failed/stale behavior, the 10-second bound, abort propagation, and zero leakage in results, UI, logs, and RPC JSON.

### Tests for User Story 3

- [x] T027 [P] [US3] Add failing adapter failure/timeout/security tests in `tests/unit/providers/zai-coding-plan/adapter-failures.test.ts`: exact messages/codes for missing key, envelope 1000, 1113, unknown envelope failure, HTTP 401/403, 429, 5xx, other status, malformed/damaged data, and network failure; 10-second whole-retrieval timeout with fake timers including a transport that ignores abort; caller abort before/during retrieval rejecting as abort; timer/listener cleanup; credential change/removal applied on the next retrieval; no retries/cache; no API key, authorization header, raw body, provider `msg`, or transport/parse text in errors or console spies — citing `data-model.md` `ZaiCodingPlanCredentialSource.resolveApiKey`, `ErrorDetail.message`, and `ErrorDetail.code`.
- [x] T028 [P] [US3] Add failing production status/security integration tests in `tests/unit/providers/zai-coding-plan/status-integration.test.ts`: wire the production catalog/`StatusService`/RPC handler and dialog/state projection with a fake plugin context and transport double; verify each failure maps to the exact `ErrorDetail` and failed/stale state, abort propagates, loaded results carry the title, non-`zai-coding-plan` providers (including pay-as-you-go `zai`) return `unsupported` with zero Z.AI fetches, and no credential/header/raw body/`msg` appears in RPC JSON, pill, modal, or console output.

### Implementation for User Story 3

- [x] T029 [P] [US3] Implement the 10-second whole-retrieval timeout and cancellation guard in `src/providers/zai-coding-plan/adapter.ts`: an internal `AbortController` linked to the caller signal, a request-scoped timer racing the whole retrieval (credential resolution via `data-model.md` `ZaiCodingPlanCredentialSource.resolveApiKey`, transport, parse, validation, formatting) even when the transport ignores abort, transport abort + unavailable `ProviderAdapterError` on timeout, abort-error propagation on caller abort, and `finally` cleanup with no retries or cache.
- [x] T030 [US3] Harden failure mapping and leak prevention across `src/providers/zai-coding-plan/client.ts`, `src/providers/zai-coding-plan/adapter.ts`, and `src/providers/zai-coding-plan/errors.ts` to satisfy `data-model.md` `ErrorDetail.message` and `ErrorDetail.code`: exact fixed messages/codes, no raw causes or provider `msg` attached or logged, no retry/cache, caller-abort propagation; verify the production binding in `src/server/index.ts` (credential resolver per retrieval, runtime fetch, clock) and fix any T027/T028 failures.

**Checkpoint**: User Story 3 is functional; credentials resolve safely per retrieval, the 10-second bound holds, and every failure mode produces the exact safe message without leaks.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, package-content guard, validation evidence, and constitution/contract review across all stories.

- [x] T031 [P] Update `README.md`, `README.ru.md`, and `src/providers/README.md` to describe the built-in Z.AI Coding Plan adapter: official `zai-coding-plan` provider scope (personal plans only), the quota endpoint and raw-key authorization, envelope-first failure handling, pill/modal behavior including the `detailTitle` extension, the production catalog with two adapters, and updated "Add a provider" guidance; remove any stale single-adapter wording.
- [x] T032 [P] Update `scripts/check-package.ts` to allow `src/providers/zai-coding-plan/**` (required files: `index.ts`, `adapter.ts`) while continuing to reject `tests/`, `specs/`, `scripts/`, `.specify/`, fixtures, and unexpected production adapters, and update the package-guard expectations in `tests/unit/providers/production-catalog.test.ts`.
- [x] T033 Run `bun run verify`, `bun run pack:check`, and `bun run fixtures:build`; resolve typecheck, Biome, dependency-cruiser, test, build, package-content, and fixture-generation failures; record the observed automated validation results in `specs/003-zai-coding-plan-adapter/quickstart.md` §6.
- [x] T034 Run the optional live validation in `specs/003-zai-coding-plan-adapter/quickstart.md` §3 only if a personal GLM Coding Plan credential is already configured; verify the pill, modal title/blocks, hidden non-Z.AI providers, refresh, and absence of secrets in UI/logs without copying credentials anywhere; record whether it was performed or skipped in `specs/003-zai-coding-plan-adapter/quickstart.md` §6; remind the owner to revoke the temporary research key afterwards.
- [x] T035 Review `src/` and feature documentation against the constitution and `specs/003-zai-coding-plan-adapter/contracts/zai-coding-plan-usage.md`: confirm `src/providers/zai-coding-plan/` imports only `src/core` and its own files (no OpenCode SDK, GUI, server, RPC, or `process.env`), the clock is accessed only through the injected port, no secrets/raw provider output/`msg` are logged, production catalog/tests/docs are consistent, and `specs/003-zai-coding-plan-adapter/checklists/requirements.md` remains untouched; fix any violations without weakening the contracts.
- [x] T036 [P] Add TSDoc to the exported constants, consumer-facing port fields, production catalog dependency fields, and adapter public properties so every exported API in `src/providers/zai-coding-plan/constants.ts`, `src/providers/zai-coding-plan/ports.ts`, `src/providers/zai-coding-plan/adapter.ts`, `src/providers/zai-coding-plan/index.ts`, and `src/providers/index.ts` documents its purpose and contract per Constitution IV.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately; T001/T002 are parallel, T003 fixes the module contract.
- **Foundational (Phase 2)**: Depends on Setup; T004–T009 block every user story.
- **User Story 1 (Phase 3)**: Depends on Foundational; no dependency on US2/US3.
- **User Story 2 (Phase 4)**: Pipeline tasks T022–T024 depend only on their failing tests (T018/T019) and can start after Foundational, but T026 (adapter wiring) depends on US1's adapter (T014) and the format work (T025).
- **User Story 3 (Phase 5)**: Depends on US1/US2 for the complete adapter and payload pipeline; adds the timeout guard, credential hardening, and failure/security integration.
- **Polish (Phase 6)**: Depends on all desired user stories.

### User Story Dependencies

- **US1 (P1)**: MVP; deliver after Foundational.
- **US2 (P2)**: Title/details formatting and pipeline depend on the adapter existing (US1) for end-to-end wiring; the pure formatter and core pipeline tasks can proceed in parallel with late US1 work if staffed.
- **US3 (P3)**: Validates and hardens the completed pipeline; serialize shared `adapter.ts` edits after US2 lands (T026 before T029/T030).

### Within Each Story

- Tests are written and fail before the corresponding implementation.
- Validation and pure formatting precede adapter/client wiring.
- Provider module implementation precedes production catalog and server composition.
- The story validation checkpoint runs before moving to the next priority.

### Parallel Opportunities

- Setup: T001 and T002 in parallel; T003 follows.
- Foundational: T004/T005/T006/T007/T008 in parallel; T009 follows T006+T007.
- US1: T010/T011/T012 are parallel test tasks; T013 precedes T014; T015→T016→T017 are sequential.
- US2: T018/T019/T020/T021 are parallel test tasks; T022/T023/T024 are parallel after their tests; T025 precedes T026.
- US3: T027/T028 are parallel test tasks; T029 follows them; T030 is the hardening gate.
- Polish: T031/T032/T036 are parallel; T033–T035 are final gates/review.

### Parallel Example: User Story 1

```bash
# Write the three failing test groups together:
Task: "Add adapter/contract tests in tests/contract/zai-coding-plan-adapter.test.ts and tests/unit/providers/zai-coding-plan/adapter.test.ts"
Task: "Add pill formatter tests in tests/unit/providers/zai-coding-plan/format.test.ts"
Task: "Update catalog/composition tests in tests/unit/providers/production-catalog.test.ts, tests/unit/providers/extensibility.test.ts, tests/unit/server/plugin.test.ts"
```

### Parallel Example: User Story 2

```bash
# Write the four failing test groups together:
Task: "Add detailTitle pipeline tests in tests/unit/core/provider-status.test.ts, tests/unit/core/subscription-controller.test.ts, tests/unit/server/status-service.test.ts, tests/unit/server/plugin.test.ts, tests/unit/gui/status-client.test.ts"
Task: "Add dialog title tests in tests/unit/gui/dialog-lifecycle.test.ts"
Task: "Add title/details format tests in tests/unit/providers/zai-coding-plan/format.test.ts"
Task: "Add modal behavior tests in tests/unit/providers/zai-coding-plan/modal-behavior.test.ts"
```

### Parallel Example: User Story 3

```bash
# Write the failing failure/timeout/security tests together:
Task: "Add adapter failure, timeout, abort, and leak tests in tests/unit/providers/zai-coding-plan/adapter-failures.test.ts"
Task: "Add production status/security integration tests in tests/unit/providers/zai-coding-plan/status-integration.test.ts"
```

---

## Data-Model Field Coverage

Every constrained field in `data-model.md` is cited by at least one implementing task.

| Constrained field | Implementing task(s) |
|-------------------|----------------------|
| Envelope `success` / `code` (success 200, rejection 1000, no-plan 1113) | T005, T007, T008, T009 |
| `data.level` | T005, T007, T025 |
| `data.limits` | T005, T007 |
| `limits[].type` | T005, T007 |
| `limits[].unit` + `limits[].number` | T005, T007 |
| `limits[].usage` | T005, T007 |
| `limits[].currentValue` | T005, T007 |
| `limits[].remaining` | T005, T007 |
| `limits[].percentage` | T005, T007 |
| `limits[].nextResetTime` | T005, T007 |
| `ZaiCodingPlanWindowUsage.allowanceCredits` | T007, T025 |
| `ZaiCodingPlanWindowUsage.usedCredits` | T007, T025 |
| `ZaiCodingPlanWindowUsage.remainingCredits` | T007 |
| `ZaiCodingPlanWindowUsage.usedPercentage` | T007, T013, T025 |
| `ZaiCodingPlanWindowUsage.nextResetAt` | T007, T025 |
| `ZaiCodingPlanUsage.tier` | T007, T025, T026 |
| `ZaiCodingPlanUsage.fiveHourWindow` | T007, T013, T026 |
| `ZaiCodingPlanUsage.weeklyWindow` | T007, T025, T026 |
| `ProviderStatusPayload.pillText` | T013, T014 |
| `ProviderStatusPayload.detailText` | T014 (temporary), T025, T026 |
| `ProviderStatusPayload.detailTitle` | T022, T023, T024, T026 |
| `ZaiCodingPlanCredentialSource.resolveApiKey` | T002, T014, T027, T029, T030 |
| `ZaiCodingPlanClock` | T002, T014, T020, T025 |
| `ErrorDetail.message` | T006, T027, T030 |
| `ErrorDetail.code` | T006, T027, T030 |

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Setup (T001–T003).
2. Complete Foundational (T004–T009).
3. Complete User Story 1 (T010–T017).
4. Stop and validate US1 with fake credential/transport doubles and the US1 scenarios in `quickstart.md`.
5. Demo the pill percentage/refresh/stale/hiding behavior before adding the modal title/breakdown or hardening diagnostics.
6. A live-usable MVP additionally requires the 10-second guard from US3 (FR-003/SC-008): the US1 checkpoint is safe on doubles, but do not point the production adapter at the real endpoint until T029 lands.

### Incremental Delivery

1. Setup + Foundational → doubles, validation, errors, client ready.
2. US1 → production adapter, catalog, composition, pill behavior → validate → MVP.
3. US2 → `detailTitle` pipeline, dialog titles, exact modal blocks → validate.
4. US3 → 10-second bound, credential hardening, failure diagnostics and leak checks → validate.
5. Polish → documentation, package guard, automated verification, optional live check, constitution review, TSDoc.

### Parallel Team Strategy

- One developer owns the provider module pipeline in Foundational (T004–T009) because doubles, validation, errors, and the client share types.
- After Foundational, US1 test tasks can be split; implementation tasks T013–T017 should be serialized because they edit related provider/catalog/server entry files.
- US2's core/RPC/GUI pipeline tasks (T022–T024) touch different files than the provider module and can proceed in parallel with US1's late implementation if staffed; T026 serializes on the adapter.
- US3 edits `adapter.ts` after US2 lands; keep T026 → T029/T030 ordered.
- Polish documentation and package-guard tasks can run in parallel after US3.

---

## Notes

- `[P]` marks tasks that touch different files and do not depend on an incomplete task.
- Tests use deterministic fakes from `tests/helpers/zai-coding-plan.ts`; no real credentials, network calls, or wall-clock reads are required.
- The temporary pill-text `detailText` from US1 is explicitly replaced by US2's exact title/details payload; do not ship the placeholder as final behavior.
- The envelope-first classification (D3 of `research.md`) is the key difference from the DeepSeek adapter: key rejection arrives inside HTTP 200, so HTTP-status-only mapping is wrong by construction.
- Existing foundation RPC method set, GUI components, settings, controller, dialog focus, and lifecycle behavior remain unchanged apart from the optional `detailTitle` field; if a test exposes a real defect, fix only the minimum integration point and preserve the foundation contracts.
- The DeepSeek adapter (`src/providers/deepseek/`) is untouched by this feature except where the production catalog/composition files register both adapters.
- `specs/003-zai-coding-plan-adapter/checklists/requirements.md` is a specification-quality artifact and must not be modified by implementation tasks.

---

## Phase 7: Convergence

- [x] T037 Recognize the key-rejection (1000) and plan-less-key (1113) envelope codes before the success-flag check in `src/providers/zai-coding-plan/usage.ts`, so a contradictory envelope (`success: true` with a documented failure code) maps to `credential_rejected` / `no_plan` instead of `unexpected_response`, and add decode tests for both cases in `tests/unit/providers/zai-coding-plan/usage.test.ts` per FR-011 and FR-016 (partial)

