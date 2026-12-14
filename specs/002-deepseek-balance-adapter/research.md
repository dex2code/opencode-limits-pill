# Phase 0 Research: DeepSeek Balance Adapter

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Date**: 2026-12-14
**Contract**: [contracts/deepseek-balance.md](./contracts/deepseek-balance.md)

## Decisions

### D1. DeepSeek's commercial account model is prepaid balance, not a quota plan

**Decision**: Model DeepSeek's commercial API account as a prepaid balance snapshot with
an availability flag and one or more currency entries. Do not invent subscription-plan
concepts such as remaining percentage, quota reset time, renewal date, token quota,
concurrency limit, or usage history.

**Rationale**: DeepSeek's official documentation describes topping up a balance,
deducting usage from granted balance first and then topped-up balance, and retrieving the
current balance from `GET /user/balance`. The response contains `is_available` and
`balance_infos` entries with `currency` (`CNY` or `USD`), `total_balance`,
`granted_balance`, and `topped_up_balance`. The Open Platform terms describe prepaid
services whose balance is consumed as the services are used. There is no documented
subscription plan or reset cycle to display.

**Alternatives considered**:

- Showing a percentage of some assumed monthly quota: no documented quota basis; rejected.
- Showing granted balance expiry or reset time: the balance API exposes no expiry/reset
  timestamp; rejected.
- Showing only a synthetic single-currency sum: would hide reported currencies and
  violate no-conversion/no-recalculation rules; rejected.

**Sources**:

- [Get User Balance](https://api-docs.deepseek.com/api/get-user-balance) — endpoint,
  response fields, currency values.
- [Models & Pricing — Deduction Rules](https://api-docs.deepseek.com/quick_start/pricing/)
  — granted balance is consumed before topped-up balance; total includes both.
- [DeepSeek Open Platform Terms of Service](https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html)
  — prepaid service and balance consumption (release/effective April 2026 version read
  during research).

### D2. Provider module with injected credential and transport ports

**Decision**: Implement the adapter as a built-in module under
`src/providers/deepseek/` with a single public entry point:

- `createDeepSeekAdapter(dependencies)` returns a `ProviderAdapter` with
  `providerID: "deepseek"`.
- Dependencies are narrow ports owned by the provider module:
  `DeepSeekCredentialSource.resolveApiKey(signal)` and a minimal `fetch`-shaped HTTP
  transport.
- Pure pieces are separated inside the module: response validation (`balance.ts`),
  display formatting (`format.ts`), HTTP status/transport error mapping (`client.ts`),
  orchestration/timeout/cancellation (`adapter.ts`), safe messages (`errors.ts`), and
  public exports (`index.ts`).
- The provider module imports only `src/core` and its own files. It never imports the
  OpenCode SDK, server, GUI, RPC, or `process.env`.
- The foundation `ProviderAdapter` / `FetchStatusInput` / `ProviderStatusPayload`
  contracts and the `StatusRpc` schema do not change.

**Rationale**: This respects the constitution's single-reason-to-change rule and module
boundaries. Credentials and network belong behind explicit server-injected ports, so
provider behavior is testable without network or real credentials. The foundation
adapter contract already carries everything the GUI needs (`pillText`, `detailText`, and
safe `ProviderAdapterError` mapping); extending it would ripple into unrelated modules
without adding behavior.

**Alternatives considered**:

- Add credential and network fields to `FetchStatusInput` and change every adapter and
  core test: broader contract churn with no benefit for this feature; rejected.
- Construct the adapter at module import time using global `fetch`/env: violates
  configuration-at-composition and makes credential/transport doubles awkward; rejected.
- Put DeepSeek HTTP/parsing in the server or GUI: breaks the adapter extension point and
  puts provider-specific parsing in the server/GUI; rejected.

### D3. Resolve the active DeepSeek credential through OpenCode's integration connection

**Decision**: The server composition resolves the API key at retrieval time from the
active connection of the official DeepSeek provider's integration:

1. Look up the provider record through OpenCode's provider API
   (`ctx.provider.get({ providerID: "deepseek" })`), returning `{ location, data }` where
   `data.integrationID` links the provider to its integration.
2. Ask OpenCode for the active connection of that integration
   (`ctx.integration.connection.active(integrationID)`).
3. Resolve the connection's credential (`ctx.integration.connection.resolve(connection)`).
4. Accept only a credential of type `key` with a non-empty key string; return it as the
   API key. Any other result resolves to `undefined`.
5. Call this chain on every retrieval. Never cache, persist, copy into plugin settings, or
   send the key to the GUI.

`Provider.Info.integrationID` is optional in the schema; if the provider record has no
`integrationID`, the resolver reports no credential rather than guessing an integration.
The live OpenCode 2.5.1 server observed during research reported the official `deepseek`
provider with `integrationID: "deepseek"`, and its integration exposed `key` and `env`
(`DEEPSEEK_API_KEY`) methods with a stored key connection. This confirms both stored and
environment-backed connections flow through the same active-connection API; the plugin
does not need to read environment variables directly.

Cancellation is checked before and after the SDK lookup. Non-abort lookup failures
resolve to `undefined` so the adapter reports the actionable missing-key failure;
cancellation rejects with an abort error. The SDK connection methods do not accept an
abort signal, so the adapter's 10-second guard also bounds the lookup.

**Rationale**: The OpenCode server plugin docs document exactly this flow for reading
active integration credentials (`const connection = await
ctx.integration.connection.active(...)`, then `resolve(connection)`), and the provider
record carries the integration ID. Per-retrieval resolution satisfies the requirement that
credential changes or removal apply no later than the next retrieval, while keeping raw
secrets server-side.

**Alternatives considered**:

- Read `DEEPSEEK_API_KEY` from `process.env` directly: bypasses the active OpenCode
  connection, violates configuration-at-composition, and fails when a stored key is
  active; rejected.
- Add a plugin-specific key setting: explicitly forbidden by FR-002/FR-009; rejected.
- Read `settings.apiKey` from provider configuration: provider credentials are managed
  through OpenCode connections and raw config values are not the active-credential API;
  rejected.
- Cache the resolved key for the plugin lifetime: would not observe credential changes or
  removal; rejected.

**Sources**:

- [OpenCode server plugins — Integrations](https://opencode.ai/docs/build/plugins/server/#integrations)
  — provider/integration lookups, `connection.active`, `connection.resolve`, credential
  values.
- [OpenCode API reference — Provider, Integration, Credential](https://opencode.ai/docs/build/api/)
  — `Provider.Info.integrationID`, `Connection.Info`, `Credential.Value`.
- `@opencode/plugin@2.5.1` local typings:
  `node_modules/@opencode/plugin/dist/promise/integration.d.ts` and
  `node_modules/@opencode/plugin/dist/promise/provider.d.ts`.
- Local read-only inspection of the running OpenCode 2.5.1 server's provider/integration
  metadata (`/api/provider`, `/api/integration/deepseek`) confirmed the provider ID,
  integration ID, and `key`/`env` methods; no credential value was read or logged.

### D4. HTTP transport, timeout, and cancellation

**Decision**: Call `GET https://api.deepseek.com/user/balance` with `Accept:
application/json` and `Authorization: Bearer <activeKey>` using an injected standard
`fetch`-shaped transport. Do not read provider `settings.baseURL` or custom endpoints.
Each retrieval uses:

- a per-request internal `AbortController` linked to the caller's `AbortSignal`;
- a 10,000 ms timer covering the entire retrieval (credential resolution, request,
  response JSON parse, and validation);
- a race that rejects with the temporarily-unavailable failure when the timer fires,
  even if a transport ignores abort, while aborting the underlying request;
- listener/timer cleanup in `finally`;
- caller abort propagated as an abort error, never as a user-visible failure;
- no internal retries and no persistent cache.

**Rationale**: FR-003 and SC-007 require cancellation and a hard 10-second bound, and the
pill must leave the retrieving state within 11 seconds. A standard `fetch` avoids adding
a runtime dependency. Injecting a minimal transport port makes it deterministic in tests.
A timer race is needed in addition to aborting `fetch` so a misbehaving or hanging
transport cannot block the returning promise.

**Alternatives considered**:

- `AbortSignal.timeout(10_000)` alone: depends on the transport honoring the signal to
  settle; a hanging fake or broken transport could still block; the combined guard is
  safer and testable.
- Add an HTTP client dependency: unnecessary; native `fetch` covers one GET request.
- Use provider `settings.baseURL` as the balance base: spec explicitly restricts support
  to the official DeepSeek provider balance service and forbids calling custom balance
  endpoints; rejected.
- Retry inside the adapter: duplicates the controller's existing refresh/retry behavior
  and could extend retrieval beyond the timeout; rejected.

### D5. Strict response validation and exact amount preservation

**Decision**: Decode the body as `unknown` and validate strictly:

- plain top-level object;
- required boolean `is_available`;
- required non-empty `balance_infos` array;
- each entry is a plain object with required `currency`, `total_balance`,
  `granted_balance`, and `topped_up_balance`;
- `currency` matches `^[A-Z]{3}$`; duplicate currencies fail the whole response;
- each amount is a JSON string matching `^\d+(?:\.\d+)?$`, rejecting numbers, signs,
  whitespace, exponents, malformed decimals, and negative values;
- unknown extra fields are ignored;
- order and exact decimal strings are preserved; no recalculation, defaulting, rounding,
  or conversion.

Any validation failure maps to the safe unexpected-response message. This intentionally
treats omitted breakdown fields as malformed even though the published API schema marks
fields as optional; FR-004/FR-008 require all reported breakdown values and forbid
inventing missing values.

**Rationale**: The DeepSeek response is untrusted external input. Strict validation keeps
the modal from showing invented zeros or malformed text, catches duplicate currencies that
would make the breakdown ambiguous, and preserves exact reported precision as required by
FR-004/FR-005/FR-008 and the edge cases. Ignoring unknown extra fields keeps the adapter
compatible with additive provider fields that do not affect display.

**Alternatives considered**:

- Lenient parse with defaults for missing fields: violates FR-004/FR-008; rejected.
- `Number`/`parseFloat` + formatting: loses precision, can round or reformat trailing
  zeros, and is locale-sensitive; rejected.
- Normalize currency codes to uppercase: changes reported data and accepts invalid codes;
  rejected.
- Reject unknown extra properties: brittle against additive provider changes; rejected.

### D6. Exact display projection

**Decision**: Implement the specification's fixed display formatting:

- Currency prefixes: `USD` → `$`, `CNY` → `¥`, other `^[A-Z]{3}$` → `<CODE> ` (with one
  space).
- Sufficient pill: formatted `total_balance` for each entry in response order, joined by
  ` · `.
- Insufficient pill: `Insufficient balance` in the `loaded` state, even when
  `is_available` is `false`; never treated as an error.
- Details: currency-code heading, `Total balance:`, `Granted balance:`,
  `Topped-up balance:` lines; blocks separated by one blank line; then one blank line and
  one `Sufficient for API calls: Yes` or `No` line; no trailing newline.
- Formatting is pure string concatenation; no locale APIs.

**Rationale**: FR-005–FR-007 and the acceptance scenarios specify exact text, ordering,
spacing, and layout. Keeping the projection pure makes both pill and modal text directly
testable. The existing GUI renders `pillText` and `detailText` unchanged, so no GUI
changes are needed.

**Alternatives considered**:

- Locale-aware formatting via `Intl`: can round/reformat and changes output by locale;
  rejected.
- Include symbols in the currency heading or omit the heading: violates the exact modal
  contract; rejected.
- Derive sufficiency from total > 0: contradicts `is_available`; rejected.

### D7. Safe failure mapping without leaking secrets or payloads

**Decision**: Define exact safe messages for each expected condition and throw
`ProviderAdapterError` with an optional stable code. Never include the API key,
authorization header, raw response body, transport error text, or raw parse error text in
messages or logs. Do not attach raw causes to user-visible error details. Caller aborts
rethrow as abort errors; timeouts become the temporarily-unavailable failure.

**Rationale**: FR-010–FR-016 require actionable, bounded messages and strict secret
handling. The foundation `StatusService` already maps `ProviderAdapterError` to safe
`ErrorDetail` and replaces unknown errors with the generic fallback; the adapter still
avoids leaking material through messages or pre-mapping errors.

**Alternatives considered**:

- Show HTTP status or provider body in the modal: leaks raw provider output and may
  include secrets/account details; rejected.
- Always return the generic fallback from the adapter: loses the actionable distinctions
  required by FR-010–FR-015; rejected.
- Log transport errors server-side: diagnostics could contain headers/body; no logging is
  needed and the requirement explicitly forbids credential material in diagnostics;
  rejected.

**Sources**:

- [DeepSeek Error Codes](https://api-docs.deepseek.com/quick_start/error_codes/) — 401
  authentication failure, 402 insufficient balance, 429 rate limit, 5xx server/overload/
  gateway errors. (403 is also mapped to credential rejection per FR-011.)

### D8. Production catalog and server composition

**Decision**:

- `src/providers/index.ts` exports a production catalog factory
  `createProductionAdapters(dependencies)` that constructs and returns the single DeepSeek
  adapter (`providerID: "deepseek"`), passing through the injected credential source and
  transport.
- `createServerPlugin` extends its adapter-factory source type to receive the plugin
  context as a second argument:
  `(options: PluginOptions, context: Plugin.Context) => readonly ProviderAdapter[]`.
  Existing factories that ignore the second parameter remain compatible; static adapter
  arrays still work.
- `src/server/credentials.ts` implements the OpenCode credential lookup from D3 behind a
  narrow structural context type.
- `src/server/index.ts` composes the production plugin by passing a factory that binds
  `createProductionAdapters` to `resolveOpenCodeApiKey(ctx, "deepseek", signal)` and the
  runtime `fetch`.
- The DeepSeek adapter is instantiated per plugin setup; no shared mutable state.
- `scripts/check-package.ts` allowlist is updated to permit `src/providers/deepseek/**`
  in the tarball while still forbidding `tests/`, `specs/`, `scripts/`, fixtures, and
  non-production adapters.
- Documentation (`README.md`, `src/providers/README.md`, `src/server/README.md`) is
  updated in the same change to reflect the built-in DeepSeek adapter and credential flow.
- Existing production-catalog guard tests are updated to assert the DeepSeek catalog
  rather than an empty catalog, while keeping the fixture-isolation check and production
  entry assertions.

**Rationale**: Credentials are obtained through OpenCode APIs available only in the
plugin setup context, so the composition root must bind them into the adapter factory.
Passing the context to the existing factory is a small backward-compatible extension
that keeps provider modules SDK-free. A factory avoids reading environment or global
state at import time and lets tests inject doubles.

**Alternatives considered**:

- Define the production adapter as a module-level singleton constructed with
  `process.env`/global fetch: violates composition-time configuration and test isolation;
  rejected.
- Have the provider module import `@opencode/plugin`: breaks the providers-only-
  depend-on-core boundary and makes provider tests need the SDK context; rejected.
- Create a separate server plugin entry for DeepSeek: splits the plugin lifecycle and
  duplicative RPC handling; rejected.
- Keep `productionAdapters` as an empty array while registering only in server code:
  violates FR-001's production-catalog requirement; rejected.

### D9. Testing and validation strategy

**Decision**: Reuse the foundation adapter contract suite for the DeepSeek adapter and
add focused unit tests with deterministic doubles:

- pure validation/format tests for every success shape and malformed edge case;
- adapter tests for exact request URL/method/headers, credential resolution per call,
  credential changes/removal, missing key, HTTP 401/403/402/429/5xx/other statuses,
  network failures, invalid JSON, timeout at 10 s (including a transport that ignores
  abort), caller abort before/during request, timer cleanup, no retries/cache, and no
  secret/body leakage in errors or console;
- server credential resolver tests with fake provider/integration contexts (stored key,
  env-resolved key, non-key credential, missing pieces, lookup failure, cancellation,
  credential change);
- server composition tests verifying the production entry registers `deepseek` and
  `listProviders` returns it, and that factory context is passed through;
- existing GUI/controller tests remain the proof that loaded/insufficient/stale/failed,
  hidden non-DeepSeek providers, refresh, settings, focus, and lifecycle behavior remain
  unchanged; add a production-catalog regression check that a non-`deepseek` provider
  (including one serving a DeepSeek-named model) stays hidden with zero DeepSeek fetch
  calls;
- update package guard tests and `pack:check` expectations; run `bun run verify`,
  `bun run pack:check`, and `bun run fixtures:build`.

No live DeepSeek credential is required for automated tests and no live call is made by
the test suite. A live manual check (optional, using an already configured DeepSeek
connection) is documented in [quickstart.md](./quickstart.md).

**Rationale**: The foundation architecture already places determinism at the adapter
boundary; fake fetch and credential doubles cover every failure branch and leak check.
The contract suite guarantees the adapter behaves like any other provider adapter. The
quickstart documents live verification without automating secrets.

**Alternatives considered**:

- Live network tests: flaky, require secrets in CI, and cannot deterministically produce
  401/402/429/timeout/malformed responses; rejected.
- Only server-level tests: miss validation/format edge cases and timeout behavior; rejected.
- Mock the whole adapter in GUI tests: would not verify the production catalog wiring;
  rejected.

## Resolved unknowns

No `[NEEDS CLARIFICATION]` markers remain in the specification, and the plan has no
unresolved technical-context items. The design choices above resolve credential access,
transport/timeout, validation strictness, formatting, failure mapping, production
composition, and test doubles using the existing OpenCode 2.5.1 SDK surface and DeepSeek
official documentation.
