# Implementation Plan: Provider Failure Reasons

**Branch**: `010-provider-failure-reasons` | **Date**: 2026-12-18 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/010-provider-failure-reasons/spec.md`

## Summary

Split the catch-all `unexpectedResponse` failure kind of every supported provider adapter
into three distinct safe reasons, keeping the frozen structural-anomaly texts verbatim:

- **Provider-reported error code inside HTTP 200** (Z.AI Coding Plan, Moonshot global +
  China): the validated numeric envelope code is surfaced as
  `Z.AI reported error code N for the usage request.` /
  `<displayName> reported error code N for the balance request.` with stable codes
  `<providerID>.provider_error_code`. Today this number is discarded entirely — the
  biggest diagnostic gain (research §R2, §R3).
- **Non-JSON body on a recognized success status** (all providers): `… returned a
  response that was not valid JSON.` with `<providerID>.invalid_json`.
- **HTTP status outside the recognized set** (all providers): `… returned unexpected
  HTTP status N.` with `<providerID>.unexpected_status`.

Only validated integers (status 100–599 per RFC 9110 §15; envelope code 0–999999) are
ever interpolated; anything else falls back to the frozen structural text (§R5, §R6).
The two shared validations move to `src/core/errors.ts` (three and two real consumers
with identical semantics — Constitution III); per-provider message templates and codes
stay in each provider (`constants.ts`/`errors.ts`), decoders (`usage.ts`, `balance.ts`)
report the envelope-code cause, clients (`client.ts`) map status and parse failures.
Pill behavior, dialog structure, existing messages/codes, retry/timeout, and logging are
unchanged; contract tests and README/README.ru failure tables plus the spec amendments
required by FR-015 land in the same change. Rollout order inside the feature: Z.AI →
Moonshot (both platforms) → DeepSeek (spec Assumptions). Package 0.7.0 → **0.8.0** (§R9).

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict; dual `tsconfig.json` + `tsconfig.gui.json`);
Node.js >= 22.12; Bun 1.4.5. No language-level or dependency changes.

**Primary Dependencies**: unchanged. Runtime: `@opencode/plugin` 2.6.4 (host contract;
untouched). Dev: `typescript`, `@biomejs/biome`, `vitest`, `dependency-cruiser`.
Zero new runtime or dev dependencies (Constitution: minimal dependencies).

**Storage**: none of the plugin's own (unchanged) — no new persistence; failure reasons
exist only in the retrieval result passed to the GUI.

**Testing**: existing Vitest suites extended, not replaced: `tests/unit/providers/*`
(client status tables, decoder tests, adapter-failures suites) and `tests/contract/`
(shared `adapter-suite.ts` + three per-provider files) assert the exact new texts and
codes; Biome, dependency-cruiser, dual `tsc --noEmit`; `bun run verify` stays the gate.

**Target Platform**: OpenCode Desktop **2.6.3** (Psychoscript GUI contract 1.21) on
macOS/Linux/Windows — unchanged by this feature; the change is server-half only.

**Project Type**: single npm package; OpenCode Desktop plugin with two halves. Only the
server half's provider adapters change; the window half and `src/rpc.ts` shape are
untouched (`ErrorDetail { message, code }` already carries arbitrary safe strings).

**Performance Goals**: parity with the current release — no additional requests, no new
allocations on success paths; failure classification stays O(1) per response.

**Constraints**: safety invariants (FR-011): only validated integers interpolated;
credentials, headers, bodies, provider `msg`, stack traces never surface. Frozen
structural texts byte-identical (FR-009). Pill labels/states unchanged (FR-012). Docs
amended in the same change (FR-015). No server-side logging changes.

**Scale/Scope**: 3 provider families (4 adapter instances), ~10 source files
(`src/providers/*/{constants,errors,client,usage,balance}.ts`, `src/core/errors.ts`),
tests under `tests/unit/providers` + `tests/contract`, two READMEs, four spec/contract
docs, one version bump.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Verdict | Evidence |
|---|-----------|---------|----------|
| 1 | I. SOLID Design | PASS | No unit gains a second reason to change: each provider module keeps owning its own failure vocabulary and HTTP mapping (extension of an existing responsibility); classification, transport, and presentation stay separated. Consumers (`adapter`, status service, GUI) keep depending on the unchanged narrow `ProviderAdapterError`/`ErrorDetail` contract — new reasons ride the existing postconditions without weakening them. |
| 2 | II. Modular Architecture | PASS | Dependencies stay directed inward: `src/providers/*` → `src/core`; the two shared guards live in `core/errors.ts` with no imports beyond the core boundary; nothing in core learns about providers. `depcruise` rules unchanged; the window half and `rpc.ts` are untouched. |
| 3 | III. Extensibility and Reuse | PASS | Adding a reason is adding entries to a provider's existing vocabulary — no stable-core edits. Reuse is extracted only where a second real consumer with identical semantics already exists: HTTP-status validation has 3 consumers (all clients), envelope-code validation 2 (Z.AI + Moonshot); per-provider message templates deliberately stay per provider (a shared message catalog would couple providers that share no text semantics). |
| 4 | IV. Self-Documenting Code | PASS | New names reveal intent (`provider_error_code`, `invalid_json`, `unexpected_status`, status/envelope-code guards); every new export is documented; README failure tables, README.ru, specs 002/003/004, and the 008 frozen contracts are amended in the same change as the behavior they describe (FR-015) — no stale docs. |
| 5 | V. Simplicity and Readability | PASS | The simplest design that satisfies the spec: two pure integer-range guards, three vocabulary entries per provider, one parameterized failure constructor per provider, no new modules, no speculative kinds (DeepSeek gets no envelope-code reason it cannot have). Nesting and function size rules unaffected; fallback centralized in the existing create-failure functions. |

**Gates**: PASS — no violations to justify. Re-checked after Phase 1 design: the contract
artifact ([contracts/failure-reasons.md](./contracts/failure-reasons.md)) and the data
model ([data-model.md](./data-model.md)) keep every decision inside the existing module
boundaries and public contracts; no violations added.

## Project Structure

### Documentation (this feature)

```text
specs/010-provider-failure-reasons/
├── plan.md                  # This file
├── research.md              # Phase 0 output: all design decisions, none open
├── data-model.md            # Phase 1 output: reason vocabulary, validated params, decode results
├── quickstart.md            # Phase 1 output: validation guide
├── contracts/
│   └── failure-reasons.md   # Phase 1 output: exact texts + codes + fallback rules per provider
├── checklists/
│   └── requirements.md      # spec quality checklist (from /speckit.specify)
└── tasks.md                 # Phase 2 output (/speckit.tasks — NOT created here)
```

### Source Code (repository root)

```text
package.json                             # CHANGED: version 0.7.0 -> 0.8.0 (research §R9)
README.md                                # CHANGED: per-provider failure tables (§R8)
README.ru.md                             # CHANGED: same tables in Russian
src/
├── core/
│   └── errors.ts                        # CHANGED: validated numeric param guards +
│                                        #   accepted ranges (research §R1)
├── providers/
│   ├── zai-coding-plan/
│   │   ├── constants.ts                 # CHANGED: 3 new messages + code suffixes
│   │   ├── errors.ts                    # CHANGED: parameterized create-failure (§R4)
│   │   ├── usage.ts                     # CHANGED: decode reports provider error code (§R3)
│   │   └── client.ts                    # CHANGED: status/parse failures mapped to new kinds
│   ├── moonshot/
│   │   ├── constants.ts                 # CHANGED: 3 new per-platform messages + suffixes
│   │   ├── errors.ts                    # CHANGED: parameterized create-failure
│   │   ├── balance.ts                   # CHANGED: decode result carries envelope code (§R3)
│   │   └── client.ts                    # CHANGED: status/parse failures mapped to new kinds
│   ├── deepseek/
│   │   ├── constants.ts                 # CHANGED: 2 new messages (invalid_json, unexpected_status)
│   │   ├── errors.ts                    # CHANGED: parameterized create-failure
│   │   └── client.ts                    # CHANGED: status/parse failures mapped to new kinds
│   └── server/                          # UNCHANGED: composition, registry, status service
rpc.ts                                   # UNCHANGED (repo root): ErrorDetail already carries {message, code}
src/gui/                                 # UNCHANGED: window half, presentation, lifecycle
tests/
├── contract/
│   ├── adapter-suite.ts                 # CHANGED: generic suite asserts documented reasons (§R7)
│   └── {zai-coding-plan,moonshot,deepseek}-adapter.test.ts   # CHANGED: exact new texts end-to-end
├── unit/providers/{zai-coding-plan,moonshot,deepseek}/
│   ├── client.test.ts                   # CHANGED: status tables + parse/decode cases
│   ├── usage.test.ts / balance.test.ts  # CHANGED: envelope-code decode cases
│   └── adapter-failures.test.ts         # CHANGED: adapter-level new-reason coverage
specs/{002-deepseek-balance-adapter,003-zai-coding-plan-adapter,004-moonshot-balance-adapters}/spec.md
                                         # CHANGED: FR/edge-case amendments (FR-015)
specs/008-codebase-review-hardening/contracts/frozen-contracts.md
                                         # CHANGED: §3 failure vocabulary extended (FR-015)
```

**Structure Decision**: existing single-package layout kept; no new modules. The change
surface is the providers' failure vocabularies and classification, two shared guards in
core, their tests, and the documentation that freezes the vocabulary (FR-015). The GUI
half, RPC schema, server composition, and all lifecycle behavior are untouched.
