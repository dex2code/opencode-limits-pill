# Findings Register: Codebase Review and Hardening

**Branch**: `008-codebase-review-hardening` | **Created**: 2026-12-17 | **Format**: data-model.md | **Method**: research.md R6

Authoritative record of the full-codebase review (spec FR-001, FR-002). Append-only: findings are never deleted; corrections reference the original ID.

## Module Verdicts

Review method: research.md R6 checklist (read all code; constitution Principles I–V; docs sync; boundary type safety; public-contract coverage). Reviewed 2026-12-17.

| Module | Verdict | Findings / Notes |
|--------|---------|------------------|
| src/core/decode.ts | clean | shared `isPlainRecord`/`UnknownRecord` (F-007 fix); one documented decode helper |
| src/core/errors.ts | clean | F-004 target: gains the shared `createAbortError` next to `isAbortError` |
| src/core/index.ts | clean | pure re-exports, one public entry point |
| src/core/provider-adapter.ts | clean | strict payload validation matches frozen contract §2/§4 |
| src/core/provider-registry.ts | clean | duplicate-safe registration, first-adapter-authoritative |
| src/core/retrieval-guard.ts | clean | shared `withRetrievalGuard` (F-005 fix); imports only core siblings, no cycle; behavior byte-equivalent to the three replaced copies |
| src/core/provider-status.ts | clean | failed decoder tolerates an empty message; the dialog applies the fixed fallback (documented, rpc.ts schema is stricter — harmless belt-and-braces) || src/core/settings.ts | clean | normalization matches frozen contract §5 |
| src/core/subscription-controller.ts | clean | single-flight, abort-late-result discard, unsupported stop, interval reschedule verified against tests/unit/core/subscription-controller.test.ts |
| src/core/subscription-state.ts | clean | state machine matches README pill/dialog matrix |
| src/rpc.ts | clean | local `ListProvidersOutput` redeclaration is the wire-shape declaration; core keeps the decode-level type (intentional) |
| src/providers/index.ts | clean | catalog factory, extension-point-only registration |
| src/providers/deepseek/adapter.ts | finding F-005 | guard copy #1 |
| src/providers/deepseek/balance.ts | finding F-007 | `isPlainRecord` copy; strict decode matches README (plain object, `^[A-Z]{3}$`, `^\d+(?:\.\d+)?$`, duplicates fail) |
| src/providers/deepseek/client.ts | clean | status mapping matches README failure table exactly (401/403/402/429/5xx/other) |
| src/providers/deepseek/constants.ts | clean | messages/codes byte-identical to README tables |
| src/providers/deepseek/errors.ts | finding F-004 | `createAbortError` copy |
| src/providers/deepseek/format.ts | clean | verbatim amounts, response order, no trailing newline |
| src/providers/deepseek/index.ts | clean | one public factory + type re-exports |
| src/providers/deepseek/ports.ts | finding F-006 | structurally duplicated port types (expected justified) |
| src/providers/moonshot/adapter.ts | finding F-005 | guard copy #2 |
| src/providers/moonshot/balance.ts | finding F-007 | `isPlainRecord` copy; strict decode (code === 0, finite figures, any sign) matches README |
| src/providers/moonshot/client.ts | clean | no 402 kind; cross-platform isolation structural |
| src/providers/moonshot/constants.ts | clean | platform configs fix identity/endpoint/currency |
| src/providers/moonshot/errors.ts | finding F-004 | `createAbortError` copy |
| src/providers/moonshot/format.ts | clean | verdict derives from the same rounded figure displayed (live-validated 2026-12-14: 4.9495897 → $4.95) |
| src/providers/moonshot/index.ts | clean | two-instance factory per platform |
| src/providers/moonshot/ports.ts | finding F-006 | structurally duplicated port types (expected justified) |
| src/providers/moonshot/round.ts | clean | exact-decimal rounding, halves away from zero, zero loses sign; covered by round.test.ts |
| src/providers/zai-coding-plan/adapter.ts | finding F-005 | guard copy #3 |
| src/providers/zai-coding-plan/client.ts | clean | raw-key header, envelope-first classification |
| src/providers/zai-coding-plan/constants.ts | clean | window pairs {unit:3,number:5}/{unit:6,number:1}, codes 1000/1113/200 byte-identical to README |
| src/providers/zai-coding-plan/errors.ts | finding F-004 | `createAbortError` copy |
| src/providers/zai-coding-plan/format.ts | clean | no Intl, UTC instants, comma grouping — matches README examples |
| src/providers/zai-coding-plan/index.ts | clean | one public factory + type re-exports |
| src/providers/zai-coding-plan/ports.ts | finding F-006 | structurally duplicated port types (expected justified) |
| src/providers/zai-coding-plan/usage.ts | finding F-007 | `isPlainRecord` copy; envelope-first decode matches README (recognized codes first, duplicated/damaged windows fail whole decode) |
| src/server/credentials.ts | finding F-004 | `createAbortError` copy; resolution chain matches frozen contract §6 |
| src/server/index.ts | clean | composition root; four identical fetch lambdas are explicit per-adapter wiring (intentional) |
| src/server/plugin.ts | clean | registry + typed RPC registration; double-guarded providerID read |
| src/server/status-service.ts | clean | abort rethrow, payload validation, safe error mapping |
| src/gui/contract.d.ts | finding F-001 | hand-curated ambient surface; maintenance policy documented in header |
| src/gui/dialog.ts | clean | body composition matches README (stale = details + error + last-update, blank-line separated); safeMessage fallback |
| src/gui/i18n/en.ts | clean | byte-identical release strings |
| src/gui/ids.ts | clean | drift-guarded by tests/unit/gui/ids.test.ts |
| src/gui/init.ts | finding F-003 | duplicate status client construction (F-008 re-categorization) |
| src/gui/pill.ts | clean | projection matches README pill matrix exactly |
| src/gui/ports.ts | clean | narrow ports; option normalization delegates to core |
| src/gui/scheduler.ts | clean | ambient frame-clock timers; teardown documented |
| src/gui/status-client.ts | clean | canonical decoders, generic safe failure, abort propagation |
| src/gui/target.ts | clean | composer-wins derivation, catalog gate, per-target controller disposal; `#publish` casts contained |
| src/gui/manifest/plugin.toml | clean | contract 1.21, `server-write` capability, version tied to package by pack guard |
| scripts/build-fixture.ts | clean | fixture wrapper generation only |
| scripts/build-gui.ts | clean | type-check + emit + manifest copy with existence assertions; ES2021 lowering rationale documented |
| scripts/check-package.ts | clean | exports, legacy-bundle ban, version tie, tarball allow/deny lists |
| tests/helpers/ (deepseek.ts, fakes.ts, gui-fakes.ts, moonshot.ts, zai-coding-plan.ts) | clean | deterministic doubles; secret-bearing adversarial responses present |
| tests/fixtures/ (fixture-server.ts, test-adapter.ts, plugin/plugin.toml) | clean | test-only fixture, never published (pack guard rejects) |
| tests/contract/ (adapter-suite.ts, provider-adapter.test.ts, deepseek-adapter.test.ts, moonshot-adapter.test.ts, zai-coding-plan-adapter.test.ts) | clean | shared contract suite: payload shape, expected failure, abort, secret-leak, determinism |
| tests/unit/core/ (provider-registry, provider-status, refresh-interval, settings, subscription-controller .test.ts) | clean | 31 checks covering the controller matrix incl. manual-refresh states, disposal, unsupported |
| tests/unit/gui/ (controller-runtime, dialog, ids, options, pill, scheduler, status-client .test.ts) | clean | runtime/dialog/pill/client behavior incl. two-window independence, catalog retraction |
| tests/unit/providers/deepseek/ (adapter, adapter-failures, balance, client, format, modal-behavior, pill-lifecycle, status-integration .test.ts) | clean | full failure matrix incl. 401/403/402/429/500/503, timeout with non-aborting transport, rotation, leak checks |
| tests/unit/providers/moonshot/ (adapter, adapter-failures, balance, client, format, round, status-integration .test.ts) | clean | full failure matrix + cross-platform isolation ("performs no requests for the other platform") |
| tests/unit/providers/zai-coding-plan/ (adapter, adapter-failures, client, format, modal-behavior, status-integration, usage .test.ts) | clean | envelope 1000/1113 in HTTP 200, unrecognized envelopes, full status matrix |
| tests/unit/providers/extensibility.test.ts + production-catalog.test.ts | clean | extension-point registration, four production adapters |
| tests/unit/server/ (credentials, plugin, status-service .test.ts) | clean | credential chain incl. abort/rotation; plugin registration; status mapping |

**Coverage invariant**: the rows above enumerate every file under `src/`, `scripts/`, and `tests/` (verified 2026-12-17: 105 TS/TOML files at review start; 107 after T018 added the two shared core modules, both recorded here). No reviewed unit may be silently skipped (SC-001).

## Findings

| ID | Location | Category | Severity | Description | Evidence | Disposition |
|----|----------|----------|----------|-------------|----------|-------------|
| F-001 | src/gui/contract.d.ts:292 | tech debt | minor | `CreateSignal` generic default is `any[]`, inconsistent with the file's own `Signal`/`ScriptSignal` defaults (`[]`, lines 202/209); the only Biome warning in the repo (`noExplicitAny`) | Biome check output 2026-12-17 (baseline, spec SC-003); file lines 202/209/292; single call site src/gui/init.ts:61 passes only `Fire()` (line 75) | **fixed** (T016) — default changed to `[]` in code; `bun run lint` reports 0 warnings (no suppression) |
| F-002 | package.json (devDependencies) | tech debt | minor | `effect@4.1.0` declared in devDependencies with zero imports in src/, tests/, scripts/ | grep for effect imports across src/tests/scripts returned no code imports (2026-12-17); bun.lock carried `@effect/platform-node*` entries | **fixed** (T017) — removed from devDependencies, lockfile regenerated; remaining `@effect/*` lock entries confirmed transitive via `@opencode/util@2.6.0` (dependency of `@opencode/plugin`), not stale; all gates green |
| F-003 | src/gui/init.ts:66,150 | optimization candidate | note | `createRpcStatusClient(gateway)` is constructed twice for the same gateway (runtime wiring at line 66, catalog bootstrap at line 150); possible redundant work per window start | src/gui/init.ts read 2026-12-17 | **fixed** — see correction F-008 |
| F-004 | src/providers/deepseek/errors.ts, src/providers/moonshot/errors.ts, src/providers/zai-coding-plan/errors.ts, src/server/credentials.ts | tech debt | minor | `createAbortError()` implemented four times with identical semantics (5-line helper); core/errors.ts is its natural home next to `isAbortError` | File review 2026-12-17 (R6 checklist): four byte-equivalent implementations compared | **fixed** (T018) — moved to src/core/errors.ts, re-exported from core/index; the four local copies removed; full suite green |
| F-005 | src/providers/deepseek/adapter.ts, src/providers/moonshot/adapter.ts, src/providers/zai-coding-plan/adapter.ts | tech debt | minor | `#withRetrievalGuard` duplicated three times (~47 lines each) with identical semantics; the only differences are the timeout constant (all 10 000 ms) and the unavailable-failure factory | File review 2026-12-17: side-by-side comparison of the three methods | **fixed** (T018) — extracted to src/core/retrieval-guard.ts (`withRetrievalGuard` with injected `timeoutMs` + `mapUnavailableFailure`); the three adapters now call it; per-provider timeout/abort/cleanup tests pass unchanged (481/481) |
| F-006 | src/providers/deepseek/ports.ts, src/providers/moonshot/ports.ts, src/providers/zai-coding-plan/ports.ts | tech debt | note | Credential-source and fetch-transport port types are structurally identical across the three providers (`resolveApiKey(signal)`, `method/headers/signal`, `status/json()`) | File review 2026-12-17 (R5 duplication analysis) | **justified** (T019) — the per-provider port types are each provider module's documented public surface (providers/README module tables; "adding one takes a module under src/providers/<id>/"); merging them would bind three provider modules' public contracts to one evolving core type to save ~30 lines, coupling their independent evolution — intentional per-provider surface isolation, same rationale as the Moonshot platform split (frozen contracts §8) |
| F-007 | src/providers/deepseek/balance.ts, src/providers/moonshot/balance.ts, src/providers/zai-coding-plan/usage.ts | tech debt | note | `isPlainRecord` implemented three times with identical semantics (untrusted-payload decode helper) | File review 2026-12-17 (R6 checklist) | **fixed** (T018) — moved to src/core/decode.ts with the `UnknownRecord` alias; the three local copies removed; full suite green |
| F-008 | F-003 (correction row) | tech debt | minor | Correction of F-003 per data-model.md (corrections are new rows referencing the original ID): re-categorized from optimization candidate to tech debt — the duplicate construction of a stateless client has no measurable performance impact; it is clarity debt, so the ≥10% optimization threshold (FR-007) does not apply | Analysis 2026-12-17: `createRpcStatusClient` is a stateless factory; two instances cost nothing measurable (see Measurement Log C4) | **fixed** (T018) — src/gui/init.ts constructs one `statusClient` shared by the runtime wiring and the catalog bootstrap; Measurement Log C4 records the evaluation |

## US2 Adverse-Condition & Failure-Matrix Verification (T011–T015)

| # | Condition | Documented outcome | Automated coverage | Result |
|---|-----------|--------------------|--------------------|--------|
| 1 | Every documented failure condition per provider (credential missing/rejected; deepseek 402 insufficient balance; zai envelope 1000/1113; rate limited; unavailable; unexpected response) | Exact message + code per frozen contracts §3 | client.test.ts status tables (401/403/402/429/500/503/599 per provider), adapter-failures suites, contract suite | 0 gaps |
| 2 | In-flight request during a target switch | Late outcome discarded, new target serves fresh | subscription-controller.test.ts ("aborts an in-flight request and discards its late result on disposal"), controller-runtime.test.ts ("discards the late outcome of a disposed target and serves the new target") | covered |
| 3 | Credential rotated between retrievals | Next retrieval uses the current credential; nothing cached | credentials.test.ts ("resolves the credential again on every call"), adapter-failures ("uses the active credential on every call, observes removal") | covered |
| 4 | Provider response violating its documented shape in a way not caught | Fails safely as unexpected response; never invented figures | decode tests per provider; status-client.test.ts ("maps malformed and transport failures to the generic safe failure") | covered |
| 5 | Timer drift around the refresh boundary | Next schedule measured from completion; interval change reschedules | subscription-controller.test.ts ("cancels the pending refresh on manual refresh and reschedules from completion", "reschedules a pending refresh with a changed interval") | covered |
| 6 | Dialog open during a refresh | Content frozen, Refresh disabled/loading, pill unchanged until settle | dialog.test.ts, controller-runtime.test.ts ("emits no state at refresh start and keeps the display until the attempt settles") | covered |
| 7 | Adversarial secret-bearing response | Keys/headers/raw bodies never reach pill, dialog, RPC output, or logs | contract suite ("does not leak secrets in its error message"), per-provider "never leaks…" suites; helpers carry `secret` payloads | covered |

**T012 outcome**: no coverage gaps found (FR-008 gap count = 0) — no new tests required; the suite already asserts every documented outcome.
**T013 outcome**: no confirmed reliability defects found by the review; the state machine, guard, decoder, and credential-chain logic verified sound (fix list empty).
**T014 outcome**: leak audit clean — pill labels come from `projectPill`/i18n, dialog text from `bodyFor`/`safeMessage`, RPC output through canonical decoders; the window-half console logs only catalog provider IDs and sanitized transport status (`src/gui/init.ts`), and `listProviders` never rejects, so the bootstrap catch path is defensive-only.
**T030 outcome** (converge correction C1): the docs-sync pass (T020) missed one drift — `src/server/README.md` §Production entry still described the two-adapter catalog; corrected to the four-adapter factory and `["deepseek", "zai-coding-plan", "moonshotai", "moonshotai-cn"]` output, matching `src/server/index.ts` and `src/providers/index.ts`; gates re-validated green with zero warnings.

## Measurement Log



| Candidate | Metric | Before | After | Delta | Outcome |
|-----------|--------|--------|-------|-------|---------|
| (baseline, not a candidate) | full verify | 3.02 s wall, all gates green, 1 warning (2026-12-17) | — | — | baseline |
| (baseline, not a candidate) | test-phase runtime | 852 ms suite duration; 481 checks / 43 files; vitest reports ~430 ms attributable to 43 spawned workers | — | — | baseline |
| (baseline, not a candidate) | npm pack unpacked size | 266.9 kB, 65 files (opencode-limits-pill-0.6.0) | — | — | baseline |
| (baseline, not a candidate) | per-gate timings | typecheck 1.27 s; lint 0.14 s; depcruise 0.39 s; test ≈1.0 s; build ≈0.6 s | — | — | baseline |
| C1 — test isolation strategy (vitest.config.ts) | test-phase suite duration | 852 ms (baseline; 830–906 ms across baseline reruns) | 426 / 326 / 320 ms across three consecutive post-change runs, 481/481 green each | ≈ −50% on the slowest observed isolated run (852 → 426), reproduced 3× | **adopted** — `isolate: false` kept; contamination risk assessed: three consecutive full-suite runs green (fake-timer and `globalThis.fetch` stub usage in tests/unit/providers/* and tests/unit/server/plugin.test.ts never leaked); `clearMocks`/`restoreMocks` active; tradeoff recorded here |
| C2 — shipped package size | npm pack unpacked size | 266.9 kB / 65 files (baseline) → 270.4 kB / 69 files after the feature (2 new core modules + their emitted window-half files, all required by the pack guard and the shipped contracts) | n/a — no removable content found | n/a | **rejected** — every tarball file is either required by scripts/check-package.ts, a shipped contract (frozen §1–§2), or the emitted window half; removing anything breaks the guard or the plugin; recorded per US4 acceptance 2 |
| C4 — duplicate status client construction | n/a (re-categorized clarity debt, see F-008) | two constructions per window start | one construction | not measurable (< any threshold) | **fixed as tech debt** under US3/T018, not as an optimization — FR-007's ≥10% threshold applies to optimizations; recorded here for completeness |
| C3 — per-gate verification runtime | whole-verify wall time (secondary: typecheck gate) | 3.02 s baseline; typecheck 1.27 s | 2.47 s after C1 adoption (−18% whole-verify, side benefit of C1); typecheck unchanged | C1's −18% reproduces | **no additional candidate adopted** — the only remaining ≥10% idea (incremental `tsc` caching) was rejected: it changes gate semantics (staleness risk across the two tsconfig programs) for a development-loop-only win; recorded per US4 acceptance 2 |
