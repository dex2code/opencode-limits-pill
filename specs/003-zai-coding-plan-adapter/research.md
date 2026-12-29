# Phase 0 Research: Z.AI Coding Plan Adapter

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Date**: 2026-12-14
**Contract**: [contracts/zai-coding-plan-usage.md](./contracts/zai-coding-plan-usage.md)

All provider facts below were verified live on 2026-12-14 against a personal Lite GLM
Coding Plan account using a temporary read-only key (5 GET requests to `api.z.ai`; the
key is to be revoked by its owner after verification). No credential is committed to the
repository or used by automated tests.

## Decisions

### D1. The GLM Coding Plan is a credit-window subscription, modeled as a usage snapshot

**Decision**: Model the subscription as one snapshot: a raw tier string plus a mandatory
5-hour window and an optional weekly window, each with credit allowance, used credits,
remaining credits, used percentage, and a reset instant. Display the reported values as
reported; invent nothing (no validity period, no per-model usage).

**Rationale**: The live quota response contains `data.level` (`"lite"`) and
`data.limits` — credit entries with `usage` (allowance), `currentValue` (used),
`remaining`, `percentage` (used share), `nextResetTime` (epoch ms). Window semantics were
confirmed live: `{unit: 3, number: 5}` is the rolling 5-hour window, `{unit: 6, number: 1}`
is the weekly window. Z.AI's quota service exposes no subscription display name or
validity period; the title is assembled from `level`, and reset times stand in for a
validity period, exactly as the specification's FR-006/FR-007 require.

**Alternatives considered**:

- Calling `model-usage`/`tool-usage` for per-model spend: out of scope per the spec; the
  modal body needs only quota data, and the tool-usage endpoint's timezone semantics are
  unverified; rejected.
- Computing the used percentage from credits instead of using `percentage`: FR-004
  forbids deriving values; rejected.
- Showing a fixed subscription name without the tier: loses free, verified information;
  rejected.

**Sources**:

- [GLM Coding Plan Overview](https://docs.z.ai/devpack/overview) — personal plans
  (Lite/Pro/Max), credit metering over 5-hour and weekly windows.
- [OpenChamber issue #3012](https://github.com/openchamber/openchamber/issues/3012) —
  live response shape, field semantics, and the API's drift history.
- Live verification 2026-12-14 (full response body captured in the session log).

### D2. Endpoint, method, and authentication

**Decision**: Call `GET https://api.z.ai/api/monitor/usage/quota/limit` with headers
`Authorization: <raw key>` (no `Bearer` prefix), `Accept-Language: en-US,en`, and
`Content-Type: application/json`. The endpoint is fixed; provider settings, custom
endpoints, and proxies are ignored.

**Rationale**: A live 2×2 matrix (raw vs `Bearer` × two candidate paths) showed both auth
forms return identical valid responses on `quota/limit`, while the alternative path
`/api/monitor/usage` documented in the August 2026 drift returns 404 today. The raw key
form matches Z.AI's official usage plugin. The two extra headers mirror the official
plugin's request shape; `Accept-Language` does not localize the observed `msg` (it came
back Chinese), which reinforces the never-surface-`msg` rule.

**Alternatives considered**:

- `Authorization: Bearer <key>`: also accepted today, but the raw form matches the
  official plugin and one fewer transformation; rejected in favor of raw.
- `/api/monitor/usage` fallback path: 404 on live verification; rejected.
- Reading `settings.baseURL` for custom endpoints: the spec restricts support to the
  official provider; rejected.

**Sources**:

- [Z.AI official usage plugin](https://github.com/zai-org/zai-coding-plugins)
  (`glm-plan-usage/scripts/query-usage.mjs`) — path, headers, raw-key authorization.
- [Z.AI OpenCode integration guide](https://docs.z.ai/devpack/tool/opencode) — the
  provider connection is an API key (no OAuth).
- Live verification 2026-12-14.

### D3. Envelope-first outcome classification

**Decision**: Classify outcomes by the payload envelope before validating data. A
response is successful only when HTTP succeeds, `success === true`, and `code === 200`.
Inside a successful HTTP response: envelope code 1000 (or any other key-rejection
indication) → `credential_rejected`; code 1113 → `no_plan`; any other envelope failure,
missing envelope, or unparseable JSON → `unexpected_response`. HTTP statuses map:
401/403 → `credential_rejected`, 429 → `rate_limited`, 5xx → `unavailable`, other
non-200 → `unexpected_response`.

**Rationale**: Live verification showed a wrong key returns HTTP 200 with
`{"code":1000,"msg":"身份验证失败。","success":false}` — unlike DeepSeek, key rejection is
not an HTTP status. HTTP-status-first mapping would misreport rejected keys as valid
responses. 401/403 additionally map to credential rejection for drift resilience (the
August 2026 incident produced transient 401s on the canonical path). Unknown envelope
codes are undocumented, so they deliberately map to the safe unexpected-response failure
instead of guessing.

**Alternatives considered**:

- Treating only `success === false && code === 1000` as rejection: brittle if Z.AI uses
  other auth codes; the spec's FR-015 says "or any other key-rejection indication";
  adopted envelope-code matching with 1000 as the recognized value and other
  `success:false` codes left as unexpected. Rejected broader guessing.
- Surfacing `msg` for diagnostics: may be non-English and may echo account details;
  FR-020 forbids it; rejected.

**Sources**: live verification 2026-12-14 (wrong-key probe), spec clarifications.

### D4. Strict decoder scope

**Decision**: Support only the live credit-entry format. Rules: envelope per D3; `data`
must be a plain object; `level`, when present, must be a string (raw value preserved for
the title map); `limits` must be a non-empty array. A row is recognized only when it is
a plain object with `type === "CREDIT_LIMIT"` and the exact `{unit, number}` window pair;
recognized windows must be unique (duplicates fail); every field `usage`, `currentValue`,
`remaining`, `percentage`, `nextResetTime` must be a finite non-negative number; the
5-hour window is mandatory, the weekly window is optional; unknown rows and unknown
fields are ignored. A damaged recognized weekly entry fails the whole response
(clarification 1); values outside logical ranges (percentage > 100, used > allowance)
display as reported (clarification 2).

**Rationale**: The API is untrusted and drifts. Strict recognition catches renames and
shape changes instead of displaying misparsed data; ignoring unknown rows/fields keeps
additive changes compatible. The damaged-weekly rule follows the agreed strict-failure
semantics; the out-of-range rule follows the "display as reported" philosophy and avoids
false failures under drift.

**Alternatives considered**:

- Supporting legacy `TOKENS_LIMIT`/`TIME_LIMIT` rows: not emulatable, not testable
  against a live account; the spec's Out of Scope excludes them; rejected.
- Skipping a damaged weekly entry while keeping 5-hour data: more drift-resilient but
  hides malformed data and was explicitly rejected in clarification 1; rejected.
- Enforcing `percentage <= 100` or `used <= usage`: rejected in clarification 2.

### D4 addendum (2026-12-29): `nextResetTime` is optional until first usage

Live capture during the `limits-fresh-session-error` investigation
(`.specify/bugs/limits-fresh-session-error/`) amended D4: until a window's first usage
request, Z.AI sends a valid `CREDIT_LIMIT` row with all credit fields present but
**without `nextResetTime`** — no reset is scheduled yet. The original rule (a required
`nextResetTime` on every recognized row) failed the whole decode, so the pill showed a
failure before the first chat request of a window.

**Amended rule**: `usage`, `currentValue`, `remaining`, and `percentage` remain required
finite non-negative numbers; `nextResetTime` is optional — absence maps to
`nextResetAt: undefined` (no scheduled reset; the display block omits the reset line),
and a present but damaged value (non-numeric, NaN, negative) still fails the decode as
`unexpected`.

**Alternatives considered**: a new failure kind for "no usage data yet" — rejected: the
captured response carries complete, displayable credit data (0 credits used, percentage
0), so failing it would hide reportable data (see Deviations in the bug's `fix.md`).

### D5. Display projection with relative and absolute reset times

**Decision**: Pill: `5h usage: <percentage>%` with the reported number converted
as-is. Title: `GLM Coding Plan Lite|Pro|Max` via the tier map, else `GLM Coding Plan`.
Detail blocks (blank-line separated): heading (`5-hour window` / `Weekly window`),
`Used: <used> / <allowance> credits (<percentage>%)` with the credit figures' integer
parts grouped by commas (`2,000`, `10,000`; fractional parts preserved as reported, no
`Intl`), and `Resets in <d> <h> <m> (<YYYY-MM-DD HH:mm> UTC)` where the relative part
counts days/hours/minutes down to the reset with zero leading units omitted, and
remaining time below one minute or elapsed renders `Resets: <instant> UTC` instead.
Absolute times are computed with `Date` UTC getters (locale-independent; `Intl` unused).

**Rationale**: These are the specification's FR-005/FR-006/FR-007/FR-008/FR-009/FR-010
exact formats, merging the previously agreed absolute-only line with the relative
countdown requested in the feature brief. Pure string formatting keeps every output
directly testable and locale-independent.

**Alternatives considered**:

- `Intl.NumberFormat`/`Intl.DateTimeFormat`: locale-dependent output; FR-010 forbids;
  rejected.
- `toLocaleString` for reset times: same problem; rejected.
- Live-ticking countdown in the modal: FR-009/out-of-scope forbid; rejected.

### D6. `detailTitle` payload extension along the existing path

**Decision**: Add optional `detailTitle` to `ProviderStatusPayload`, the loaded
`ProviderStatusResult`, the `loaded`/`stale` `SubscriptionState` variants, the
`StatusRpc.fetchStatus` output schema, and the dialog title preference — the seven touch
points listed in the plan's Design Outline. Validation mirrors `pillText` (non-empty,
line-break-free). Adapters and providers without the field keep today's titles.

**Rationale**: FR-006 requires the modal title to carry the subscription name, which no
existing payload field can hold. Each touched file already owns that payload concern;
the field is optional with a fallback, so no consumer branches on provider identity. A
key discovery: `src/rpc.ts` declares `additionalProperties: false` for the
`fetchStatus` output, so the optional schema property MUST be added there — this
corrects the earlier assumption that RPC stays untouched. `exactOptionalPropertyTypes`
requires conditional inclusion (absent stays absent) rather than explicit `undefined`.

**Alternatives considered**:

- Encoding the title into `detailText` and parsing it in the GUI: couples layers to a
  text protocol and breaks the stale-title requirement; rejected.
- A new RPC method returning titles: duplicates the payload path; rejected.
- Generic `title`/`metadata` map on the payload: speculative generality (YAGNI); the
  second consumer does not exist; rejected.

### D7. Clock injection for relative reset times

**Decision**: `ZaiCodingPlanAdapterDependencies` includes `clock: () => number`; the
adapter reads it once per retrieval and passes the value to the pure formatter.
Production injects `() => Date.now()`; tests inject fixed values.

**Rationale**: The constitution's Architecture Standards list the clock among external
systems accessed behind interfaces, and FR-009's relative countdown is only testable
with a controlled "now". One read per retrieval keeps the five-hour and weekly blocks
consistent.

**Alternatives considered**:

- Calling `Date.now()` inside `format.ts`: untestable relative times and a hidden
  dependency in a pure module; rejected.
- Deriving "now" from the HTTP `Date` response header: undocumented behavior, extra
  coupling; rejected.

### D8. Credential resolution reuses the existing server resolver

**Decision**: `src/server/index.ts` injects
`resolveOpenCodeApiKey(context, ZAI_CODING_PLAN_PROVIDER_ID, signal)` unchanged.
`src/server/credentials.ts`, `plugin.ts`, and the GUI credential flow need no code
changes.

**Rationale**: The resolver is provider-agnostic: `ctx.provider.get` →
`integrationID` → `integration.connection.active` → `connection.resolve` → accept
`type === "key"` with a non-empty key. The local OpenCode 2.5.1 instance was inspected
read-only during research: the `credential` table holds an active row with
`integration_id = "zai-coding-plan"` (label "Z.AI Coding Plan"), and the default model in
`opencode.jsonc` is `zai-coding-plan/glm-5.3-flash` — the same chain that already works
for DeepSeek. Per-retrieval resolution satisfies FR-013.

**Alternatives considered**:

- A z.ai-specific resolver or OAuth flow: z.ai's OpenCode connection is key-only
  ([docs](https://docs.z.ai/devpack/tool/opencode)); rejected.
- Caching the key: violates FR-013; rejected.

**Sources**: local read-only inspection of OpenCode Desktop 2.5.1 storage (metadata
only; no credential value read or logged), [Z.AI OpenCode guide](https://docs.z.ai/devpack/tool/opencode).

### D9. Production catalog, package guard, and documentation

**Decision**: `ProductionAdapterDependencies` gains `zaiCodingPlan`;
`createProductionAdapters` returns both adapters; `scripts/check-package.ts` allows
`src/providers/zai-coding-plan/**` and requires its `index.ts`/`adapter.ts`;
`README.md`, `README.ru.md`, and `src/providers/README.md` are updated in the same
change.

**Rationale**: Mirrors the established "Add a provider" recipe; the catalog is the single
registration point, and the package guard must ship the new module while still rejecting
tests, fixtures, specs, and unexpected adapters.

**Alternatives considered**: lazy/optional registration, separate plugin entries,
or shipping the adapter unregistered — all violate FR-001/foundation behavior; rejected.

### D10. Testing strategy

**Decision**: Reuse the foundation adapter contract suite plus unit tests with
deterministic doubles: fixtures built from the live captured response (both windows),
only-5h, unknown tier, auth-in-200, 1113, 429, 5xx, timeout (including transports that
ignore abort), caller abort, and leak checks; injected clock covers relative-time rules;
core/GUI/server tests cover the `detailTitle` pipeline; composition tests assert the
two-adapter catalog and hidden non-Z.AI providers (including pay-as-you-go `zai`).

**Rationale**: Same determinism boundary as the foundation and DeepSeek features; no
network or live credential in tests. The leak check must additionally assert the
provider-supplied `msg` never appears (FR-020).

**Alternatives considered**: live network tests (flaky, secret-dependent; rejected);
GUI-only tests (miss decoder edge cases; rejected).

## Resolved unknowns

No `[NEEDS CLARIFICATION]` markers remain in the specification, the three spec
clarifications are integrated into the design, and the plan has no unresolved
technical-context items. The one corrected assumption is recorded in D6: the RPC output
schema must declare the optional `detailTitle` property.
