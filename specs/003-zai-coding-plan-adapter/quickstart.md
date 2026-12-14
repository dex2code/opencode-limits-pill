# Quickstart: Z.AI Coding Plan Adapter

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Contracts**: [zai-coding-plan-usage.md](./contracts/zai-coding-plan-usage.md)
**Data model**: [data-model.md](./data-model.md)

This is a validation guide, not an implementation. Run it after the implementation tasks
are complete.

## Prerequisites

- Node.js >= 22.12 and Bun 1.4.5 (local development versions).
- OpenCode Desktop 2.5.1 for manual verification only.
- No real Z.AI credential or network access is required for the automated suite.
- For the optional live validation, a personal GLM Coding Plan connected in OpenCode
  (`/connect` → Z.AI Coding Plan → API key).

## 1. Automated verification

```bash
bun install
bun run verify
bun run pack:check
```

Expected:

- typecheck, Biome, and dependency-cruiser pass with no forbidden imports (provider code
  imports only `src/core` and its own module files);
- all existing foundation tests pass unchanged plus the new envelope/entry validation,
  formatting, credential, failure, timeout, cancellation, `detailTitle` pipeline, server
  composition, and production-catalog tests;
- the GUI bundle builds as `dist/gui-experimental.cjs`;
- the packed tarball contains `src/providers/zai-coding-plan/**` (and
  `src/providers/deepseek/**`) and still contains no `tests/`, `specs/`, `scripts/`,
  fixture files, or unexpected production adapters.

The adapter contract suite MUST also pass for the Z.AI Coding Plan adapter with
simulated transport/credential doubles.

## 2. Simulated validation matrix

The automated tests use an injected fake transport, credential source, and clock; no real
network or credentials are involved. They cover the following expected outcomes:

### Pill, title, and modal (successful responses)

| Fixture | Expected pill | Expected title | Expected details |
|---------|---------------|----------------|------------------|
| Live-shape fixture: tier `lite`, 5h used 98 / 2,000 (4%), weekly used 1,757 / 10,000 (17%) | `5h usage: 4%` | `GLM Coding Plan Lite` | Both blocks in order with grouped figures and reset lines |
| Only 5h entry reported | `5h usage: <pct>%` | Tier-dependent | Only the `5-hour window` block; state loaded |
| Tier `pro` / `max` | — | `GLM Coding Plan Pro` / `GLM Coding Plan Max` | — |
| Tier unknown (e.g. `turbo`) or absent | — | `GLM Coding Plan` | Body unaffected |
| Percentage `0` / `100` | `5h usage: 0%` / `5h usage: 100%` | — | — |
| Fractional percentage `4.5` | `5h usage: 4.5%` | — | Displayed as reported |
| Out-of-range values (percentage 120, used > allowance) | Reported values | — | Displayed as reported; not a failure |
| Weekly exhausted (100%) with 5h at 4% | `5h usage: 4%` | — | Weekly never appears in the pill |
| Reset in 2h 15m at 2026-12-14 19:34 UTC | — | — | `Resets in 2h 15m (2026-12-14 19:34 UTC)` |
| Reset in 3d 5h 18m at 2026-12-19 15:55 UTC | — | — | `Resets in 3d 5h 18m (2026-12-19 15:55 UTC)` |
| Reset elapsed or < 1 minute away | — | — | `Resets: <YYYY-MM-DD HH:mm> UTC` (no relative part) |
| Large credit figures (`1,234,567`) | — | — | Integer part comma-grouped; values unchanged |

### Failures and security

| Condition | Expected safe message in failed/stale modal | Code |
|-----------|---------------------------------------------|------|
| No active credential | `Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_missing` |
| Envelope `success:false`, code 1000 inside HTTP 200; HTTP 401/403 | `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_rejected` |
| Envelope code 1113 (pay-as-you-go key) | `The API key is not associated with a GLM Coding Plan.` | `zai-coding-plan.no_plan` |
| HTTP 429 | `Z.AI rate limit reached. Try again later.` | `zai-coding-plan.rate_limited` |
| 10-second timeout, network failure, HTTP 5xx | `Z.AI is temporarily unavailable. Try again later.` | `zai-coding-plan.unavailable` |
| Damaged weekly entry, missing/duplicate 5h, unknown envelope failure, malformed JSON, other HTTP status | `Z.AI returned an unexpected usage response.` | `zai-coding-plan.unexpected_response` |

Also verify automatically:

- first-retrieval failure shows `Failed to get data!`; later failure keeps the last
  successful title and breakdown in the stale modal with the error reason and
  last-successful-update note; recovery clears stale;
- caller abort cancels the request without a user-visible failure;
- a hanging request is terminated at 10 seconds even if the transport ignores abort;
- credential resolution runs per retrieval and uses a changed/removed key next time;
- the `detailTitle` pipeline: validation accepts absent/valid and rejects invalid titles;
  state transitions preserve the title into stale; the dialog prefers the payload title
  in loaded/stale and keeps the existing titles otherwise (failed unchanged);
- no API key, authorization header, raw response body, provider `msg`, or transport error
  text appears in the pill, modal, RPC result, errors, or console output;
- non-`zai-coding-plan` providers (including pay-as-you-go `zai` and DeepSeek models
  under other IDs) show no pill and trigger zero Z.AI requests.

## 3. Optional live validation in OpenCode Desktop

Only run this if you already have a personal GLM Coding Plan connection configured. Do
not paste secrets into logs, issues, or chat. Revoke any temporary verification key
afterwards.

1. Build the production GUI if needed:

   ```bash
   bun run build
   ```

2. Confirm the Z.AI Coding Plan provider is connected in OpenCode (stored API key via
   `/connect`).
3. Load the plugin package in OpenCode Desktop (local testing: a plugin entry pointing at
   this repository; production entries: server `src/server/index.ts`, GUI bundle
   `dist/gui-experimental.cjs`).
4. Select a model whose provider is `zai-coding-plan` (for example
   `zai-coding-plan/glm-5.3-flash`).
5. Verify:
   - the pill passes through `Retrieving data...` and then shows `5h usage: <N>%` with
     the percentage reported for the 5-hour window;
   - clicking the pill opens the modal titled `GLM Coding Plan <Tier>` (or
     `GLM Coding Plan` if the tier is not reported) with the `5-hour window` block and,
     when reported, the `Weekly window` block — each with `Used: X / Y credits (N%)` and
     a `Resets in ... (date UTC)` line;
   - no per-model usage, no subscription expiry date, no top-up action;
   - switching to a pay-as-you-go `zai` model or any other provider hides the pill;
   - waiting for a refresh updates the percentage, breakdown, and countdowns;
   - the plugin logs and UI contain no API key, authorization header, or raw JSON body.
6. Optional live failure checks (only if safe for your account):
   - block network access to `api.z.ai` and wait for the next refresh: the last title and
     breakdown stay visible in the stale state with
     `Z.AI is temporarily unavailable. Try again later.`; restore connectivity and
     confirm stale clears;
   - a pay-as-you-go key in the Z.AI Coding Plan connection would show the no-plan
     message; switch back and reconnect properly afterwards.

## 4. Regression checks

- Existing foundation and DeepSeek checks (pill/dialog states, focus, settings, refresh
  intervals, lifecycle) must pass unchanged; the DeepSeek adapter is untouched.
- `bun run fixtures:build` still generates the non-production fixture package.
- `bun run pack:check` confirms both built-in modules ship and fixtures/tests remain
  excluded.

## 5. Troubleshooting

| Symptom | Check |
|---------|-------|
| Pill hidden on a GLM model | Confirm the model's provider ID is exactly `zai-coding-plan`; check `listProviders` includes it; the plugin server must be loaded. A pay-as-you-go `zai` model never shows a pill. |
| Missing-key message | Confirm OpenCode has an active Z.AI Coding Plan connection; reconnect the provider. |
| Rejected-key message | The key was rejected (envelope code 1000 or HTTP 401/403); reconnect the Z.AI Coding Plan provider. |
| No-plan message | The key belongs to an account without a personal GLM Coding Plan (e.g. pay-as-you-go). |
| Unexpected-response message | Z.AI's undocumented response shape changed; compare against [data-model.md](./data-model.md) and the validation tests. |
| Temporarily unavailable | Check network access to `https://api.z.ai/api/monitor/usage/quota/limit`; requests time out after 10 seconds. |
| Countdown looks frozen | By design: relative reset times update at refresh cadence, not live (FR-009). |
| Credential change not reflected | The next retrieval must resolve the active credential again; check the resolver/composition tests. |
| Pack check fails | Verify the allowlist permits `src/providers/zai-coding-plan/**` and rejects `tests/**` and non-production adapters. |

## 6. Validation record

Recorded 2026-12-14 on macOS (implementation session) after completing
[specs/003-zai-coding-plan-adapter/tasks.md](./tasks.md).

### Automated gates

| Command | Result |
|---------|--------|
| `bun run verify` | PASS — typecheck, Biome (91 files), dependency-cruiser (43 modules, 75 dependencies, 0 violations), Vitest 37 files / 329 tests, GUI build `dist/gui-experimental.cjs` |
| `bun run pack:check` | PASS — 47 files, built-in DeepSeek and Z.AI Coding Plan adapters included, no fixture or unexpected production adapters |
| `bun run fixtures:build` | PASS — fixture package regenerated at `tests/fixtures/plugin` |

### Automated coverage

- Strict envelope/entry validation: live-shape fixture (both windows), only-5h, unknown
  and absent tier, envelope codes 1000/1113/unknown, malformed envelopes, missing/damaged
  windows, duplicate windows, unknown entry kinds, out-of-range and fractional values
  displayed as reported, negative/non-numeric failures.
- Exact pill, subscription title, and modal formatting: `5h usage: N%` (integer, zero,
  hundred, fractional), tier map with generic fallback, thousands grouping, relative
  countdowns with zero-unit omission, absolute-only lines for elapsed/imminent resets,
  UTC instants, single blank line between blocks, no trailing newline.
- Adapter/contract suite: provider identity, payload validity (including `detailTitle`),
  per-retrieval credential resolution and changes/removal, raw-key authorization without
  Bearer, HTTP 401/403/429/5xx/other, network/JSON failures, 10-second timeout including
  transports that ignore abort, hanging credential lookup, caller abort before/during,
  timer cleanup, no retries/cache, one clock read per retrieval, and no key/header/
  raw-body/provider-msg/console leaks.
- `detailTitle` pipeline: payload validation and result decoding, controller state
  pass-through with stale preservation, `StatusService` projection, RPC schema with the
  optional property, dialog title preference with the existing generic fallbacks.
- Production catalog and composition: two registered adapters, injected credentials/
  fetch/clock, unsupported providers (including pay-as-you-go `zai`) with zero fetches,
  RPC `listProviders`/`fetchStatus` integration.
- Existing foundation and DeepSeek suites pass unchanged (except the intentionally
  updated two-adapter catalog expectations).

### Optional live validation

Skipped: live validation requires a manual OpenCode Desktop session with a configured
personal GLM Coding Plan connection (steps in §3). No live credential was used by the
automated suite; the temporary research key used during the specification phase must be
revoked by its owner in the Z.AI console.
