# Research: Moonshot Balance Adapters

Feature: `/specs/004-moonshot-balance-adapters/spec.md` · Date: 2026-12-14

Resolves every open question for the second production adapter package: the two official
Moonshot AI pay-as-you-go providers (`moonshotai`, `moonshotai-cn`). All facts below were
verified against primary sources on 2026-12-14; the spec's Assumptions section carries the
product-level sources, and this document records the engineering decisions built on them.

## R1. One shared module, two platform instances

**Decision**: a single module `src/providers/moonshot/` with a `MoonshotPlatform`
configuration value (provider ID, display name, balance URL, currency code, currency
symbol) and one adapter class; the production catalog instantiates it twice and registers
two `ProviderAdapter` entries.

**Rationale**: the spec (FR-001) requires identical behavior except for the platform's
balance service, currency, and display name. The core contract keys adapters on a single
`providerID` string and the registry matches exact IDs, so one adapter per provider ID is
mandatory; parameterizing one module by a platform constant is the minimal way to get two
entries without duplicated logic. This mirrors how the module layout guidance ("all
provider-specific data in module-level constants") already separates data from behavior.

**Alternatives considered**:
- Two independent modules (`moonshotai/`, `moonshotai-cn/`) — rejects: ~6 duplicated files
  with identical logic and a guaranteed drift risk for validation/formatting rules.
- One adapter object matching both provider IDs — rejects: `ProviderAdapter.providerID` is
  a single exact string; the foundation registry performs exact-ID activation (FR-018).

## R2. Amount rendering without rounding

**Decision**: amounts are rendered with the language's default number-to-string
conversion (`String(number)`), which produces the shortest decimal representation that
round-trips the exact binary value. No `Intl`, no `toFixed`, no thousand grouping. A
negative amount renders as `-` before the currency symbol (`-$2.5`). Pill amounts are
always positive (an available balance ≤ 0 renders as the insufficient-balance text
instead, so the negative-sign rule only affects the modal's cash line in practice).

**Rationale**: balance figures arrive as JSON numbers, not decimal strings (unlike
DeepSeek). ECMAScript `Number.prototype.toString` yields the shortest string that parses
back to the same double, so a value parsed from reported JSON text renders without
rounding, precision loss, or floating-point artifacts — satisfying FR-004 ("display as
reported … MUST NOT round") deterministically and locale-independently. Documented
examples (`49.58894`, `46.58893`, `3.00001`) round-trip verbatim.

**Alternatives considered**:
- `toFixed(2)` — rejects: rounds; a reported `49.58894` would display `$49.59` (FR-004
  and the edge case "more fractional digits than documented examples" forbid this).
- `Intl.NumberFormat` — rejects: locale-dependent output and currency-style formatting
  (existing formatting contract is explicitly locale-independent without `Intl`).
- Preserving the raw JSON text slice — rejects: the injected transport returns parsed
  JSON per the existing port shape; re-parsing raw text to preserve trailing zeros
  (`8.0`) adds machinery for no user-visible value and is not required by the spec.

**Documented boundary**: values with magnitude ≥ 1e21 render in scientific notation per
ECMAScript semantics. Such balances are outside any realistic account; the decoder still
accepts them (any finite number is valid per the spec), and the contract records the
rendering rule as `String(number)` semantics rather than inventing a failure the service
does not define.

## R3. Envelope success rule

**Decision**: success requires a plain-object payload with `code` exactly the number `0`
and a plain-object `data` with the three required figures. `status` and `scode` are not
read; unknown payload and `data` properties are ignored. Any other `code` value, a
missing/unusable `code`, or a non-object `data` maps to the unexpected-response failure.

**Rationale**: the official documentation states "Response code. 0 indicates success."
and shows `scode`/`status` without documented semantics (unlike Z.AI's envelope, whose
`success` flag carries documented meaning). Keying success off the documented field and
ignoring undocumented ones follows the established untrusted-response posture: never
guess semantics that the provider does not define.

**Alternatives considered**: requiring `status === true` as well — rejected: no documented
meaning; a stricter check risks misclassifying unknown-but-valid responses as failures,
and the failure cost of a relaxed rule is bounded (a malformed figure still fails
validation independently).

## R4. Sufficiency derivation and the `Insufficient balance` constant

**Decision**: sufficiency is derived once, in the pure formatting layer, as
`availableBalance > 0`; the pill renders exactly `Insufficient balance` when the test
fails. The string is a per-module constant (`MOONSHOT_INSUFFICIENT_PILL`), duplicated
from DeepSeek's identical copy rather than hoisted into core.

**Rationale**: Moonshot documents the boundary (available ≤ 0 → inference calls are
rejected) but provides no explicit flag, so the derivation is the spec's FR-006. The
derivation lives with the other display decisions (formatting) and the domain model keeps
only reported values. The constant stays duplicated because sharing it would add a core
display-copy contract for one string; the constitution forbids speculative
generalization and cross-module imports of provider internals, and each provider module
already owns its copy/paste-safe constants.

**Alternatives considered**: deriving in the decoder and storing a boolean in the domain
model — rejected as redundant derived state; `> 0` is a one-line pure check at display
time with a single definition point.

## R5. Credentials and platform isolation

**Decision**: both adapters resolve their credential per retrieval through the existing
provider-agnostic resolver `resolveOpenCodeApiKey(context, <providerID>, signal)`, bound
once at server composition for each provider ID. No new resolver logic; no plugin key;
environment-backed connections (`MOONSHOT_API_KEY`, declared by both providers in the
catalog) are accepted when active, matching the DeepSeek behavior. Platform isolation is
structural: each adapter instance receives only its own platform's credential source and
balance URL, so one platform's key can never be sent to the other platform's service.

**Rationale**: the resolver chain (`provider.get` → `integrationID` →
`integration.connection.active` → `resolve`) already covers stored key connections and
environment-backed connections for the two existing providers; Moonshot providers use the
same connect flow (`opencode auth login` → paste key). The spec's FR-002/FR-009/FR-010
map directly onto this mechanism. Cross-platform isolation (FR-009, edge case) falls out
of instance-level binding rather than runtime checks.

**Alternatives considered**: a shared credential cache keyed by env-var name — rejects:
per-retrieval fresh resolution is the established rule (FR-010); the two providers
happen to declare the same env variable name in the catalog, but the active connection
resolution is per provider and must stay that way.

## R6. Failure taxonomy

**Decision**: the six failure kinds established by the existing adapters, with
platform-parameterized messages and stable codes prefixed by the provider ID
(`moonshotai.credential_missing`, `moonshotai-cn.credential_rejected`, …):

| Condition | Kind |
|---|---|
| No key resolvable for the provider | `credentialMissing` |
| HTTP 401 or 403 (includes documented cross-platform key mismatch) | `credentialRejected` |
| HTTP 429 | `rateLimited` |
| Timeout, transport failure, HTTP 5xx | `unavailable` |
| Malformed envelope/figures, JSON parse failure, other non-200 status | `unexpectedResponse` |

**Rationale**: the Moonshot balance endpoint documents 200/401/500 responses; the general
error page documents 401 authentication (+ platform key isolation), 403 permission, 429
rate limits and quota signals, and 5xx server errors. There is no documented 402 (the
DeepSeek insufficient-balance signal): low balance is in-band data on this endpoint, so
that kind is not needed. Mapping 403 to the key-rejected message follows the existing
adapter convention and is recorded as a tradeoff in the spec's Assumptions.

**Alternatives considered**: a dedicated "permission denied" message for 403 (IP
allowlist causes) — rejected for this feature: it would introduce a new failure kind and
message taxonomy shared by only one adapter, for a cause the service documents mainly
for organization setups; reconnect guidance remains the primary remediation. Recorded as
a spec-level tradeoff, revisitable without contract changes.

## R7. No foundation changes

**Decision**: core, RPC, GUI, server services, and settings are untouched. The payload is
`{ pillText, detailText }` with no `detailTitle` (Moonshot exposes no subscription name;
the spec keeps the existing generic modal title), no new RPC fields, no settings, and no
display changes beyond the adapter itself.

**Rationale**: unlike feature 003, every UI requirement is satisfiable by the existing
payload shape (the balance presentation was designed for DeepSeek and reused verbatim).
The changes are confined to a new provider module, two catalog entries, server
composition bindings, the package-guard allowlist, tests, and documentation.

**Alternatives considered**: none — the foundation already supports this feature as-is.

## R8. Testing strategy

**Decision**: run the shared adapter contract suite twice (once per platform instance)
with deterministic doubles; parameterize the unit suites for decoding, formatting,
client classification, and adapter orchestration over both platform configs, adding
platform-specific assertions (endpoint URL, currency code/symbol, display name in every
message); update the production-catalog, extensibility, server-composition, and
package-guard tests for the four-adapter catalog.

**Rationale**: identical behavior except platform constants is exactly what
parameterized tests express; platform-specific assertions pin the isolation requirements
(FR-009) and the per-platform messages (FR-011–FR-015). Fake `fetch`, fake credential
source, and fake timers cover every acceptance scenario and edge case without live
credentials.

**Alternatives considered**: per-platform duplicated test files — rejected: the shared
suite pattern from the existing providers already parameterizes by harness; duplication
would drift.

## Sources (primary, verified 2026-12-14)

- Balance endpoint, fields, units, insufficiency boundary — global:
  https://platform.moonshot.ai/docs/api/balance ; China:
  https://platform.moonshot.cn/docs/api/balance
- HTTP error meanings (401 incl. platform key isolation, 403, 429 quota/rate, 5xx):
  https://platform.kimi.ai/docs/api/errors.md
- OpenCode provider catalog entries (`moonshotai`, `moonshotai-cn`,
  `kimi-code-plan-global`, `kimi-code-plan-cn`, env `MOONSHOT_API_KEY`):
  https://models.dev (via `models.dev/api.json`)
- OpenCode connect flow: https://platform.kimi.ai/docs/guide/open-code.md
- Balance example numbers (`49.58894`, `46.58893`, `3.00001`): documented response
  examples on both balance pages.
