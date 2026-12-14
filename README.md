# opencode-limits-pill

**English** | [Русский](README.ru.md)

A provider-aware subscription and balance pill for OpenCode Desktop. The plugin shows a
compact status pill above the prompt input for the model selected in the active session,
opens a details dialog on demand, and lets the user configure how often status is
refreshed. Provider-specific logic lives in built-in adapters; the core, server, RPC, and
GUI are provider-agnostic.

The repository currently ships the complete pill lifecycle foundation and four built-in
production adapters: the official DeepSeek provider (`deepseek`), which displays the
account's prepaid DeepSeek Open Platform API balance; the official Z.AI Coding Plan
provider (`zai-coding-plan`), which displays the GLM Coding Plan subscription's 5-hour and
weekly credit windows; and the two official Moonshot AI pay-as-you-go providers
(`moonshotai` global, `moonshotai-cn` China), which display the prepaid Open Platform
balance of each platform. A test-only fixture adapter under `tests/fixtures/` supports
manual validation and is never published.

## Features

### Active-model pill

- The pill is shown only for the routed session and its selected model when the model's
  `providerID` has a registered adapter.
- It is hidden when there is no active session, no selected model, or the provider has no
  adapter. No status request or refresh timer is created in those cases.
- Switching session, model, variant, or provider disposes the previous target and starts
  the next one fresh: in-flight requests are aborted, pending timers are cancelled, late
  responses are ignored, and no previous snapshot is reused.
- The pill has five states:

| State | Pill label | Visual | Activation |
|-------|------------|--------|------------|
| Hidden | no pill | — | — |
| Retrieving | `Retrieving data...` | `status` icon, no danger/warning tone | does nothing (no dialog) |
| Loaded | adapter `pillText` | `status` icon | opens the details dialog |
| Failed | `Failed to get data!` | `circle-x` icon, danger tone | opens the error dialog |
| Stale | last successful `pillText` | `circle-exclamation` icon, warning tone | opens the last details, error, and last-successful-update note |

- Pill labels stay on one line; the host truncates long text without changing composer
  geometry.
- Loading, failed, and stale pills are keyboard-activatable (Enter/Space) as well as
  clickable.

### Details dialog

- Loaded state: the title is the adapter-supplied subscription name when the payload
  provides one (for example `GLM Coding Plan Lite`), otherwise the generic
  `Subscription status`; the body is the adapter's `detailText`, rendered as plain text
  with preserved line breaks and wrapping (no Markdown or HTML).
- Failed state: title `Subscription data unavailable`, body is the safe error message, or
  the fixed fallback `Subscription data could not be retrieved.` when the message is empty
  or whitespace-only.
- Stale state: the title keeps the adapter-supplied subscription name when present,
  otherwise `Subscription status (stale)`; the body is the last successful `detailText`,
  then the error reason, then `Last successful update: <localized time>` separated by
  blank lines.
- While a dialog is open for the same target, a scheduled refresh updates its content in
  place without closing or reopening it.
- The dialog closes when the user activates `Close`, presses Escape, or clicks outside it.
  A session, model, or provider change also closes it; it never opens during `retrieving`.
- Focus handling: the Close button receives initial focus. On close, focus returns to the
  pill that opened the dialog while it is still mounted; otherwise it moves to the prompt
  input. Plugin teardown closes the dialog without restoring focus.

### Refresh scheduling

- A supported target retrieves immediately when it becomes active, then refreshes every
  180 seconds by default.
- Refreshes are single-flight: a new retrieval never overlaps an in-flight one; the next
  refresh is scheduled after the current request settles.
- Changing the refresh interval reschedules the pending refresh without restarting the
  app. If a request is in flight, the new interval applies when scheduling the next one.
- No timer or retrieval exists while no supported target is active.
- After a successful load, a failed refresh keeps the last successful text and marks the
  pill stale with the error reason until a later refresh succeeds. A first-retrieval
  failure shows `Failed to get data!`.
- Caller cancellation (target switch, teardown, dialog/controller disposal) aborts the
  request and is never shown as a user-visible failure.
- The controller owns no timers directly; `Clock`, `Scheduler`, and `IntervalReader` are
  injected by the GUI setup.

### Settings

The plugin registers a global settings store (`refreshIntervalSeconds`) and a settings
page titled **Subscription limits** with one row, **Refresh interval**:

- default: 180 seconds;
- accepted values: plain whole seconds from 30 to 3600 inclusive (leading/trailing
  whitespace is trimmed; decimals, signs, empty values, and out-of-range numbers are
  rejected);
- a rejected draft shows the inline error `Enter a whole number from 30 to 3600.` and
  keeps the previously stored interval active;
- accepted values apply immediately and persist across restarts and updates;
- missing or invalid stored values normalize to 180 seconds;
- OpenCode Desktop 2.5.1 retains the plugin-scoped `Store.global` when the plugin is
  removed (research D9), so a reinstall keeps the saved interval, or starts at 180 seconds
  if none was saved. Removal still leaves no pill, dialog, refresh timer, or in-flight
  request.

### Install, update, and remove

The native OpenCode lifecycle commands are:

```bash
opencode2 plugin add opencode-limits-pill
opencode2 plugin update opencode-limits-pill
opencode2 plugin remove opencode-limits-pill
```

The plugin is published on npm as
[opencode-limits-pill](https://www.npmjs.com/package/opencode-limits-pill); this lifecycle
was verified against `0.1.0` on 2026-12-14.

- `add` installs the package and makes both plugin halves available in OpenCode Desktop
  without manual file changes.
- `update` replaces the plugin code while preserving saved settings and exposing at most
  one pill and one refresh schedule.
- `remove` removes the server plugin and GUI runtime, leaving no pill, dialog, or
  background refresh.

Supported platform: OpenCode Desktop 2.5.1. The GUI plugin API is experimental and pinned
through `@opencode/plugin@2.5.1`.

## Supported providers

### DeepSeek (`deepseek`)

The built-in adapter is active only for the official provider identifier `deepseek`.
Other providers, including providers that serve DeepSeek models under another identifier
or use a custom endpoint, remain hidden unless they have their own adapter.

DeepSeek's API platform uses a prepaid pay-as-you-go balance, not a subscription quota.
The plugin displays the reported balance without inventing percentages, reset/renewal
dates, token quotas, concurrency limits, usage history, or top-up actions.

#### Pill and details

- **Sufficient balance** (`is_available: true`): the pill shows each reported currency's
  total balance in response order, joined by ` · ` (space, `·`, space):
  - USD: `$110.00`
  - CNY: `¥50.00`
  - multiple currencies: `¥50.00 · $110.00`
  - any other valid three-letter currency code: `<CODE> <amount>`, for example
    `EUR 12.00`
- **Insufficient balance reported by DeepSeek** (`is_available: false` in a successful
  HTTP 200 response): the pill shows exactly `Insufficient balance` in the loaded state,
  remains openable, and is not treated as a failed retrieval.
- **Details**: each currency is shown as a block in response order, separated by one blank
  line, followed by one blank line and a single sufficiency line:

```text
USD
Total balance: $110.00
Granted balance: $10.00
Topped-up balance: $100.00

Sufficient for API calls: Yes
```

For multiple currencies:

```text
CNY
Total balance: ¥50.00
Granted balance: ¥5.00
Topped-up balance: ¥45.00

USD
Total balance: $110.00
Granted balance: $10.00
Topped-up balance: $100.00

Sufficient for API calls: Yes
```

The final line reflects `is_available` exactly (`Yes`/`No`) and is never inferred from the
amounts. Amounts are displayed exactly as reported: never parsed, rounded, padded, summed,
or converted. There is no trailing newline.

#### Strict response validation

The balance endpoint response is untrusted input. A response is accepted only when:

- the top-level JSON value is a plain object;
- `is_available` is a boolean;
- `balance_infos` is a non-empty array;
- every entry is a plain object with `currency`, `total_balance`, `granted_balance`, and
  `topped_up_balance`;
- every currency is a string matching `^[A-Z]{3}$` and is unique within the response;
- every balance is a JSON string matching `^\d+(?:\.\d+)?$` (non-negative decimal, any
  number of fractional digits; signs, whitespace, exponents, commas, and numeric JSON
  values fail).

Unknown extra properties are ignored. Entry order is preserved, and all amount strings
are kept byte-for-byte. The values are valid even when `total_balance` differs from
`granted_balance + topped_up_balance`, when a `"0.00"` total is marked sufficient, or when
a positive total is marked insufficient. Missing fields, an empty list, malformed data,
duplicate currencies, or an unexpected HTTP status fail the retrieval.

#### Credentials

- The adapter uses the active credential already configured for the `deepseek` provider
  in OpenCode — either a stored key connection or an active environment-backed connection
  resolved by OpenCode (for example `DEEPSEEK_API_KEY`). No plugin-specific API key or
  credential setting exists.
- The server resolves the active credential on every retrieval; there is no cache or
  persistence. A credential change or removal is reflected no later than the next
  retrieval.
- The resolver chain is: `provider.get({ providerID: "deepseek" })` →
  `Provider.Info.integrationID` → `integration.connection.active(integrationID)` →
  `integration.connection.resolve(connection)` → accept only a `type: "key"` credential
  with a non-empty key.
- Missing provider/integration/connection/credential, a non-key credential, an empty or
  whitespace-only key, or a non-abort lookup failure produces the missing-key failure.
  Cancellation rejects with an abort error instead.
- The API key is used only in the outgoing `Authorization` header. It is never shown in
  the GUI, RPC output, errors, logs, settings, or persisted state.

#### Request and timeout

- Fixed request: `GET https://api.deepseek.com/user/balance` with
  `Authorization: Bearer <apiKey>` and `Accept: application/json`.
- Provider chat `settings.baseURL` overrides, custom endpoints, and chat proxies are not
  used for balance retrieval.
- No retries and no persistent/cross-request cache inside the adapter; refresh cadence is
  owned by the GUI controller.
- A hard 10-second timeout bounds the entire retrieval, including credential resolution,
  network transfer, and response parsing. A request-scoped timer aborts the operation and
  rejects after 10 seconds even if the injected transport ignores `AbortSignal`.
- Caller cancellation rejects with an abort error and produces no user-visible failure;
  timeout, network failure, and HTTP 5xx produce the unavailable failure.
- The HTTP transport is injected at composition; production uses the runtime's standard
  `fetch`.

#### Failure messages

All provider failures are safe, fixed English strings. They map to the existing lifecycle:
a first-retrieval failure shows the failed pill/dialog; a failure after a successful load
keeps the last balance as stale and shows the message in the stale dialog.

| Condition | Modal message | Optional code |
|-----------|---------------|---------------|
| No usable active credential | `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.` | `deepseek.credential_missing` |
| HTTP 401 or 403 | `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.` | `deepseek.credential_rejected` |
| HTTP 402 | `DeepSeek reports insufficient balance.` | `deepseek.insufficient_balance` |
| HTTP 429 | `DeepSeek rate limit reached. Try again later.` | `deepseek.rate_limited` |
| 10-second timeout, network/transport failure, or HTTP 5xx | `DeepSeek is temporarily unavailable. Try again later.` | `deepseek.unavailable` |
| Malformed/incomplete balance data, invalid amount/currency, duplicate currency, empty list, JSON parse failure, or any other non-200 HTTP status | `DeepSeek returned an unexpected balance response.` | `deepseek.unexpected_response` |

- HTTP 402 is a failed retrieval with `DeepSeek reports insufficient balance.`; a
  successful HTTP 200 response whose `is_available` is `false` is the loaded
  `Insufficient balance` state, not a failure.
- Unexpected thrown values outside `ProviderAdapterError` map to the generic fallback
  `Subscription data could not be retrieved.` with no code.
- API keys, authorization headers, raw response bodies, raw transport errors, and stack
  traces are never exposed in UI, RPC output, errors, or logs.

Official DeepSeek references used for the adapter:
[Get User Balance](https://api-docs.deepseek.com/api/get-user-balance),
[Error Codes](https://api-docs.deepseek.com/quick_start/error_codes/), and
[Integrate with OpenCode](https://api-docs.deepseek.com/quick_start/agent_integrations/opencode/).

### Z.AI Coding Plan (`zai-coding-plan`)

The built-in adapter is active only for the official provider identifier
`zai-coding-plan` — personal GLM Coding Plan subscriptions (Lite/Pro/Max). Other providers
stay hidden, including Z.AI's separate pay-as-you-go API provider (`zai`) and any proxy
provider. Team Coding Plans are not supported and are not specially detected: if the
quota service answers for such a key, the response displays under the general rules with
the generic `GLM Coding Plan` title for an unrecognized tier.

The subscription is metered in credits over a rolling 5-hour window and a weekly window.
The quota service is undocumented and has drifted before, so the adapter classifies every
unrecognized response shape as a safe unexpected-response failure.

#### Pill and details

- **Pill** (loaded): `5h usage: <N>%` — the used percentage of the 5-hour window exactly
  as reported (`5h usage: 4%`, fractional values like `5h usage: 4.5%` are shown as
  reported). The weekly window never appears in the pill.
- **Details title** (loaded and stale): `GLM Coding Plan Lite`, `GLM Coding Plan Pro`, or
  `GLM Coding Plan Max` from the reported tier; an unrecognized or missing tier shows
  `GLM Coding Plan`.
- **Details**: the mandatory 5-hour block and, when Z.AI reports it, the weekly block,
  separated by one blank line with no trailing newline. Credit figures group thousands
  with commas; percentages are shown as reported; reset lines combine a relative countdown
  with an absolute UTC instant (locale-independent, no `Intl`):

```text
5-hour window
Used: 98 / 2,000 credits (4%)
Resets in 2h 15m (2026-12-14 19:34 UTC)

Weekly window
Used: 1,757 / 10,000 credits (17%)
Resets in 2d 5h 18m (2026-12-16 22:37 UTC)
```

The relative countdown reflects the moment of the last successful retrieval and updates at
the refresh cadence; it does not tick live. When a reset is less than a minute away or has
elapsed, the line shows only the absolute time (`Resets: 2026-12-14 19:34 UTC`).

#### Strict response validation

Z.AI answers with a JSON envelope inside HTTP 200, and rejections arrive inside
successful HTTP responses, so outcomes are classified envelope-first:

- success requires `success: true` and `code: 200`;
- envelope code `1000` (or HTTP 401/403) means the key was rejected; code `1113` means
  the key has no associated personal GLM Coding Plan; both codes are recognized
  regardless of the `success` flag; any other failed envelope is an unexpected response;
- `data.limits` must be a non-empty array; only `CREDIT_LIMIT` entries with the exact
  window pairs `{unit: 3, number: 5}` (5 hours) and `{unit: 6, number: 1}` (weekly) are
  recognized — other entry kinds and window pairs are ignored;
- the 5-hour entry is mandatory; a duplicated or damaged recognized entry (any of
  `usage`, `currentValue`, `remaining`, `percentage`, `nextResetTime` missing,
  non-numeric, or negative) fails the whole retrieval; the weekly entry is optional and,
  when present, must be well-formed;
- values outside logical ranges (percentage above 100, used credits above the allowance)
  are displayed exactly as reported; unknown extra fields are ignored.

Legacy token/time entry kinds from older accounts are not supported; such responses fail
safely with the unexpected-response message.

#### Credentials and request

- The adapter uses the active credential configured for the `zai-coding-plan` provider in
  OpenCode (an API key entered through the provider connect flow; there is no OAuth).
  Resolution is per retrieval through the same provider → integration → active connection
  chain as DeepSeek; nothing is cached or persisted, and a credential change applies no
  later than the next retrieval.
- Fixed request: `GET https://api.z.ai/api/monitor/usage/quota/limit` with
  `Authorization: <apiKey>` (raw key, no `Bearer` prefix), `Accept-Language: en-US,en`,
  and `Content-Type: application/json`. Provider `settings.baseURL` overrides, proxies,
  and alternate paths are not used.
- A hard 10-second timeout bounds the whole retrieval (credential resolution, HTTP,
  parsing, validation) even if the transport ignores abort; caller cancellation stays
  invisible. No retries, no cache.
- Provider-supplied failure descriptions may be non-English and are never surfaced; the
  API key, headers, and raw bodies never reach the UI, RPC output, errors, or logs.

#### Failure messages

| Condition | Modal message | Optional code |
|-----------|---------------|---------------|
| No usable active credential | `Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_missing` |
| Envelope key rejection (code 1000) inside HTTP 200, or HTTP 401/403 | `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_rejected` |
| Envelope code 1113 | `The API key is not associated with a GLM Coding Plan.` | `zai-coding-plan.no_plan` |
| HTTP 429 | `Z.AI rate limit reached. Try again later.` | `zai-coding-plan.rate_limited` |
| 10-second timeout, network/transport failure, or HTTP 5xx | `Z.AI is temporarily unavailable. Try again later.` | `zai-coding-plan.unavailable` |
| Malformed/unrecognized response, unknown envelope failure, JSON parse failure, or any other non-200 HTTP status | `Z.AI returned an unexpected usage response.` | `zai-coding-plan.unexpected_response` |

Reference: [GLM Coding Plan Overview](https://docs.z.ai/devpack/overview) and the
[Integrate Z.AI with OpenCode guide](https://docs.z.ai/devpack/tool/opencode).

### Moonshot AI (`moonshotai` and `moonshotai-cn`)

One shared adapter module is instantiated twice: `moonshotai` serves the global Moonshot
Open Platform and `moonshotai-cn` serves the China platform. Each instance is active only
for its exact provider identifier; every other provider — including the Kimi For Coding
subscription providers (`kimi-code-plan-global`, `kimi-code-plan-cn`) — stays hidden
without any request. Platform isolation is structural: an instance only ever contacts its
own platform's endpoint with its own credential, so a global key is never sent to the
China service or vice versa.

Moonshot's Open Platforms use a prepaid pay-as-you-go balance, not a subscription quota.
The plugin displays the reported figures without inventing percentages, reset/renewal
dates, token quotas, usage history, or top-up actions.

#### Pill and details

- **Sufficient balance** (`available_balance > 0`): the pill shows the available balance
  with the platform's currency symbol in the exact reported precision (shortest exact
  decimal form, no rounding, no grouping): `$49.58894` for the global platform and
  `¥49.58894` for the China platform.
- **Insufficient balance** (`available_balance <= 0`, the documented boundary at which
  inference calls are rejected): the pill shows exactly `Insufficient balance` in the
  loaded state, remains openable, and is not treated as a failed retrieval. This is the
  only value the adapter derives.
- **Details**: the platform currency heading, the three labelled lines, one blank line,
  and exactly one sufficiency line derived from `availableBalance > 0`:

```text
USD
Available balance: $49.58894
Voucher balance: $46.58893
Cash balance: $3.00001

Sufficient for API calls: Yes
```

The China platform renders the same block with the `CNY` heading and `¥` amounts and never
shows the global platform's figures or currency. Negative amounts render the minus sign
before the symbol (for example `-$2.5` for negative cash). There is no trailing newline
and no adapter-supplied modal title.

#### Strict response validation

The balance endpoint response is untrusted input. A response is accepted only when:

- the top-level JSON value is a plain object;
- `code` is exactly the number `0` (the documented success marker; any other number, a
  missing or non-numeric `code` fails);
- `data` is a plain object;
- `available_balance`, `voucher_balance`, and `cash_balance` are each present, JSON
  numbers, and finite — any sign is valid, and a string figure fails (unlike DeepSeek);
- `scode`, `status`, and unknown payload/`data` fields are ignored.

Values are carried exactly as reported: totals are never recalculated, converted, or
rounded.

#### Credentials, request, and timeout

- Each instance resolves the active credential of its own provider (`moonshotai` or
  `moonshotai-cn`) on every retrieval — a stored key connection or an active
  environment-backed connection (`MOONSHOT_API_KEY`) resolved by OpenCode. Nothing is
  cached or persisted; a credential change or removal applies no later than the next
  retrieval.
- Fixed request: `GET https://api.moonshot.ai/v1/users/me/balance` (global) or
  `GET https://api.moonshot.cn/v1/users/me/balance` (China) with
  `Authorization: Bearer <apiKey>` and `Accept: application/json`. Provider
  `settings.baseURL` overrides, custom endpoints, and proxies are not used.
- No retries and no persistent/cross-request cache inside the adapter; refresh cadence is
  owned by the GUI controller.
- A hard 10-second timeout bounds the entire retrieval, including credential resolution,
  network transfer, and response parsing, even if the injected transport ignores
  `AbortSignal`. Caller cancellation rejects with an abort error and produces no
  user-visible failure.
- The HTTP transport is injected at composition; production uses the runtime's standard
  `fetch`.

#### Failure messages

All provider failures are safe, fixed English strings per platform; `<Name>` is
`Moonshot AI` or `Moonshot AI (China)` below.

| Condition | Modal message | Optional code |
|-----------|---------------|---------------|
| No usable active credential | `<Name> API key is not configured. Connect the <Name> provider in OpenCode.` | `moonshotai[-cn].credential_missing` |
| HTTP 401 or 403 (including the documented cross-platform key mismatch) | `<Name> rejected the API key. Reconnect the <Name> provider in OpenCode.` | `moonshotai[-cn].credential_rejected` |
| HTTP 429 | `<Name> rate limit reached. Try again later.` | `moonshotai[-cn].rate_limited` |
| 10-second timeout, network/transport failure, or HTTP 5xx | `<Name> is temporarily unavailable. Try again later.` | `moonshotai[-cn].unavailable` |
| Malformed envelope/figures, JSON parse failure, or any other non-200 HTTP status | `<Name> returned an unexpected balance response.` | `moonshotai[-cn].unexpected_response` |

There is no HTTP 402 kind: a low balance arrives as in-band data (`available_balance <= 0`
→ loaded `Insufficient balance`), not as an error response, on this endpoint.

Official Moonshot references used for the adapter:
[global balance endpoint](https://platform.moonshot.ai/docs/api/balance),
[China balance endpoint](https://platform.moonshot.cn/docs/api/balance), and the
[platform error reference](https://platform.kimi.ai/docs/api/errors.md).

### Other providers

Any provider without a built-in adapter stays hidden and triggers no status request.
Adding an adapter requires only a new module under `src/providers/<provider-id>/` and one
registration in `src/providers/index.ts`; see [src/providers/README.md](src/providers/README.md).

## Architecture

```text
src/core       framework-free contracts, state machine, controller, settings, error mapping
src/rpc.ts     shared typed RPC contract (StatusRpc)
src/providers  built-in production catalog and the DeepSeek / Z.AI Coding Plan / Moonshot adapters
src/server     plugin setup, registry, status service, OpenCode credential resolver, RPC host
src/gui        SolidJS GUI: pill projection, dialog, settings, RPC client, runtime composition
```

Package exports:

- `.` → `src/server/index.ts` — default server plugin named `opencode-limits-pill`;
- `./rpc` → `src/rpc.ts` — typed `StatusRpc` contract;
- `./gui-experimental` → `dist/gui-experimental.cjs` — single-file CommonJS GUI bundle
  built by Vite with `@opencode/plugin/gui/vite`.

Dependency direction is enforced by `bun run depcruise`
(`.dependency-cruiser.cjs`):

- no circular dependencies;
- `core` imports no GUI, server, providers, RPC, Solid, OpenCode SDK, Effect, or Electron;
- `gui` imports neither `server` nor `providers`;
- `server` does not import `gui`;
- `providers` depend on `core` and their own files, never on GUI, server, or RPC;
- `rpc.ts` does not import implementations.

The TUI has no plugin part. The server registers `listProviders` and `fetchStatus` via
`StatusRpc`; the GUI discovers the provider catalog through `listProviders`, decodes every
RPC response with the canonical decoders, and requests status only for the active
supported provider. Detailed module documentation lives in:

- [src/core/README.md](src/core/README.md)
- [src/server/README.md](src/server/README.md)
- [src/gui/README.md](src/gui/README.md)
- [src/providers/README.md](src/providers/README.md)

## Local testing

### Test against a connected DeepSeek account

Build the GUI bundle first (the package root exports `dist/gui-experimental.cjs`):

```bash
bun run build
```

Point the global `opencode.json(c)` at this repository:

```jsonc
{
  "plugins": [
    {
      "package": "/absolute/path/to/opencode-limits-pill"
    }
  ]
}
```

Restart OpenCode Desktop, ensure the official `deepseek` provider has an active
connection, and select a DeepSeek model. The manual checklist and failure checks are in
[specs/002-deepseek-balance-adapter/quickstart.md](specs/002-deepseek-balance-adapter/quickstart.md).
Never paste a real API key into logs, issues, or chat.

The same setup works for Z.AI Coding Plan: connect the official `zai-coding-plan`
provider, select a GLM model, and follow
[specs/003-zai-coding-plan-adapter/quickstart.md](specs/003-zai-coding-plan-adapter/quickstart.md).

For the Moonshot platforms: connect `moonshotai` (global key) and/or `moonshotai-cn`
(China key), select a Moonshot model of the matching platform, and follow
[specs/004-moonshot-balance-adapters/quickstart.md](specs/004-moonshot-balance-adapters/quickstart.md).

### Fixture adapter

A non-production fixture package validates the foundation UI and lifecycle without a real
provider:

```bash
bun run build
bun run fixtures:build
```

This generates `tests/fixtures/plugin/` with its own `package.json`, `server.js`, and the
production GUI bundle. Add it to `opencode.json(c)`:

```jsonc
{
  "plugins": [
    {
      "package": "/absolute/path/to/opencode-limits-pill/tests/fixtures/plugin",
      "options": {
        "providerID": "zai-coding-plan",
        "mode": "success",
        "pillText": "42% left",
        "detailText": "Hourly limit: 42% remaining\nResets in 35 minutes",
        "errorMessage": "Simulated provider failure"
      }
    }
  ]
}
```

Options: `providerID` (must exactly match the active model's provider ID), `mode`
(`success`, `fail`, `slow`, `fail-once`, `fail-after-success`), `pillText`, `detailText`,
`errorMessage`, optional `slowMs` (default 1000), and optional `secret` for leak checks.
See [specs/001-provider-limits-pill/quickstart.md](specs/001-provider-limits-pill/quickstart.md)
for the full matrix.

## Development

Requirements: Node.js >= 22.12, Bun 1.4.5, OpenCode Desktop 2.5.1 for manual checks.

```bash
bun install
bun run verify          # typecheck, Biome, dependency-cruiser, Vitest, GUI build
bun run pack:check      # checks exports and npm tarball contents
bun run fixtures:build  # generates tests/fixtures/plugin for manual validation
bun run lifecycle:check <specifier>  # add/list/update/remove against a package or git specifier
```

Individual scripts: `bun run typecheck`, `bun run lint`, `bun run depcruise`,
`bun run test`, `bun run build`. `pack:check` requires a built `dist/gui-experimental.cjs`.
`lifecycle:check` accepts a specifier argument or `OPENCODE_PLUGIN_SPECIFIER` and requires
`opencode2` on `PATH`.

Test layout:

- `tests/contract/` — shared adapter contract suite plus DeepSeek, Z.AI Coding Plan, and
  Moonshot contract coverage;
- `tests/unit/core/` — registry, status decoders, settings validation, controller,
  state transitions;
- `tests/unit/server/` — plugin composition/factory context, status service, credential
  resolution;
- `tests/unit/providers/` — production catalog, extensibility, and per-adapter validation,
  formatting, client, adapter failures/timeout/abort/leak checks, modal behavior, status
  integration for DeepSeek and Z.AI Coding Plan;
- `tests/unit/gui/` and `tests/ui/` — target runtime, pill projection, dialog/focus
  lifecycle, settings page/store, RPC client, interval changes, setup integration;
- `tests/helpers/` — deterministic credential, transport, scheduling, and UI fakes.

Package guard (`bun run pack:check`) verifies the expected exports, requires
`src/server/index.ts`, `src/rpc.ts`, `dist/gui-experimental.cjs`, `package.json`, and the
built-in DeepSeek, Z.AI Coding Plan, and Moonshot adapter files, and rejects `tests/`,
`specs/`, `scripts/`, `.specify/`, fixtures, and any unexpected production adapter from
the tarball.

### Current verification state

- Automated gates pass (`bun run verify`, `bun run pack:check`, `bun run fixtures:build`).
- Live validation against a real DeepSeek account is a documented manual step in
  [specs/002-deepseek-balance-adapter/quickstart.md](specs/002-deepseek-balance-adapter/quickstart.md);
  automated tests use deterministic credential and transport doubles.
- Live validation of the Z.AI Coding Plan adapter against a real connected plan is a
  documented manual step in
  [specs/003-zai-coding-plan-adapter/quickstart.md](specs/003-zai-coding-plan-adapter/quickstart.md)
  and has not been performed yet; automated tests use deterministic doubles and a
  live-shape response fixture.
- Live validation of the Moonshot adapters was performed on 2026-12-14 with the configured
  official `moonshotai` key: the real balance endpoint returned a documented payload rendered
  as `$4.96198` with the exact `USD` breakdown and `Sufficient for API calls: Yes`, the
  cross-platform key mismatch produced the China platform's `credential_rejected` message, and
  a missing China credential produced `credential_missing`; the key never appeared in any
  output (see
  [specs/004-moonshot-balance-adapters/quickstart.md](specs/004-moonshot-balance-adapters/quickstart.md)).
  The China-platform success path is still a manual step (no `moonshotai-cn` key is
  configured); the visual Desktop pill check passed on 2026-12-14 with the local worktree
  plugin. Automated tests use deterministic credential and transport doubles parameterized
  over both platforms.
- Manual Desktop validation of the foundation UI/settings with the fixture plugin is
  recorded in
  [specs/001-provider-limits-pill/quickstart.md](specs/001-provider-limits-pill/quickstart.md).
- The native `add`/`update`/`remove` lifecycle was verified on 2026-12-14 against the
  published `opencode-limits-pill@0.1.0` (same quickstart, §8, "Native lifecycle
  validation"); the tasks in
  [specs/001-provider-limits-pill/tasks.md](specs/001-provider-limits-pill/tasks.md) are
  all complete.

## License

MIT
