# opencode-limits-pill

**English** | [Русский](README.ru.md)

A provider-aware subscription and balance pill for OpenCode Desktop. The plugin shows a
compact status pill above the prompt input for the model selected in the active session,
opens a details dialog on demand, and lets the user configure how often status is
refreshed. Provider-specific logic lives in built-in adapters; the core, server, RPC, and
GUI are provider-agnostic.

The repository currently ships the complete pill lifecycle foundation and one built-in
production adapter for the official DeepSeek provider (`deepseek`), which displays the
account's prepaid DeepSeek Open Platform API balance. A test-only fixture adapter under
`tests/fixtures/` supports manual validation and is never published.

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

- Loaded state: title `Subscription status`, body is the adapter's `detailText`, rendered
  as plain text with preserved line breaks and wrapping (no Markdown or HTML).
- Failed state: title `Subscription data unavailable`, body is the safe error message, or
  the fixed fallback `Subscription data could not be retrieved.` when the message is empty
  or whitespace-only.
- Stale state: title `Subscription status (stale)`, body is the last successful
  `detailText`, then the error reason, then `Last successful update: <localized time>`
  separated by blank lines.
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

### Other providers

Any provider without a built-in adapter stays hidden and triggers no status request.
Adding an adapter requires only a new module under `src/providers/<provider-id>/` and one
registration in `src/providers/index.ts`; see [src/providers/README.md](src/providers/README.md).

## Architecture

```text
src/core       framework-free contracts, state machine, controller, settings, error mapping
src/rpc.ts     shared typed RPC contract (StatusRpc)
src/providers  built-in production provider catalog and the DeepSeek adapter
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

- `tests/contract/` — shared adapter contract suite plus DeepSeek contract coverage;
- `tests/unit/core/` — registry, status decoders, settings validation, controller,
  state transitions;
- `tests/unit/server/` — plugin composition/factory context, status service, credential
  resolution;
- `tests/unit/providers/` — production catalog, extensibility, and DeepSeek validation,
  formatting, client, adapter failures/timeout/abort/leak checks, pill lifecycle, modal
  behavior, status integration;
- `tests/unit/gui/` and `tests/ui/` — target runtime, pill projection, dialog/focus
  lifecycle, settings page/store, RPC client, interval changes, setup integration;
- `tests/helpers/` — deterministic credential, transport, scheduling, and UI fakes.

Package guard (`bun run pack:check`) verifies the expected exports, requires
`src/server/index.ts`, `src/rpc.ts`, `dist/gui-experimental.cjs`, `package.json`, and the
built-in DeepSeek adapter files, and rejects `tests/`, `specs/`, `scripts/`, `.specify/`,
fixtures, and any unexpected production adapter from the tarball.

### Current verification state

- Automated gates pass (`bun run verify`, `bun run pack:check`, `bun run fixtures:build`).
- Live validation against a real DeepSeek account is a documented manual step in
  [specs/002-deepseek-balance-adapter/quickstart.md](specs/002-deepseek-balance-adapter/quickstart.md);
  automated tests use deterministic credential and transport doubles.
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
