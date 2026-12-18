# opencode-limits-pill

**English** | [Русский](README.ru.md)

A provider-aware subscription and balance pill for OpenCode Desktop: a compact pill above
the prompt input for the active session's model, a details dialog on demand, and a
configurable refresh interval. Provider logic lives in built-in adapters; core, server,
RPC, and GUI are provider-agnostic. A test-only fixture adapter under `tests/fixtures/`
supports manual validation and is never published.

## Supported providers

| Provider             | Provider ID       | Billing model                     | Pill (loaded)                                          | Details modal                          |
| -------------------- | ----------------- | --------------------------------- | ------------------------------------------------------ | -------------------------------------- |
| DeepSeek             | `deepseek`        | prepaid API balance               | currency totals joined by ` · ` or `Insufficient balance` | per-currency totals + sufficiency     |
| Z.AI Coding Plan     | `zai-coding-plan` | personal GLM Coding Plan          | `5h usage: <N>%`                                       | plan tier + 5-hour/weekly windows      |
| Moonshot AI (global) | `moonshotai`      | prepaid Open Platform balance     | available balance rounded to hundredths or `Insufficient balance` | USD breakdown + sufficiency |
| Moonshot AI (China)  | `moonshotai-cn`   | prepaid Open Platform balance     | same as global, `¥`                                    | CNY breakdown + sufficiency            |

An adapter activates only for its exact provider identifier; any other provider —
alternate identifiers, proxies, the Kimi For Coding subscription providers — stays hidden
with zero requests. Adding one takes a module under `src/providers/<provider-id>/` and a
registration in `src/providers/index.ts`; see
[src/providers/README.md](src/providers/README.md).

### DeepSeek (`deepseek`)

Prepaid pay-as-you-go balance, not a subscription quota; the plugin never invents
percentages, reset dates, quotas, usage history, or top-up actions.

**Pill and details**

- Sufficient (`is_available: true`): each reported currency's total in response order,
  joined by ` · ` — `$110.00`, `¥50.00`, `¥50.00 · $110.00`; any other valid code renders
  `<CODE> <amount>` (e.g. `EUR 12.00`).
- DeepSeek-reported insufficient (`is_available: false`): exactly `Insufficient balance` —
  a loaded, openable state, not a failure.
- Details: one block per currency in response order, then one sufficiency line:

```text
USD
Total balance: $110.00
Granted balance: $10.00
Topped-up balance: $100.00

Sufficient for API calls: Yes
```

The final line mirrors `is_available` exactly. Amounts render verbatim: never parsed,
rounded, padded, summed, or converted. No trailing newline.

**Strict response validation** — the response is untrusted input, accepted only when:

- the top-level value is a plain object, `is_available` is a boolean, `balance_infos` is a
  non-empty array;
- every entry has `currency`, `total_balance`, `granted_balance`, `topped_up_balance`;
- `currency` matches `^[A-Z]{3}$` and is unique;
- every balance is a string matching `^\d+(?:\.\d+)?$` (signs, whitespace, exponents,
  commas, numeric JSON values fail).

Unknown properties are ignored; entry order and amount strings are preserved
byte-for-byte. `total_balance` need not equal `granted + topped`; a `"0.00"` total marked
sufficient or a positive total marked insufficient displays as reported. Anything else —
missing fields, empty list, duplicates, unexpected HTTP status — fails the retrieval.

**Credentials** — the active credential of the `deepseek` provider (stored key or
environment-backed `DEEPSEEK_API_KEY`), resolved on every retrieval through `provider.get`
→ `integrationID` → `connection.active` → `connection.resolve` (only `type: "key"`,
non-empty key). No plugin-specific key setting, no cache; a change applies no later than
the next retrieval. The key is used only in the `Authorization` header and never reaches
GUI, RPC output, errors, logs, or persisted state.

**Request** — `GET https://api.deepseek.com/user/balance` with
`Authorization: Bearer <apiKey>` and `Accept: application/json`. Provider
`settings.baseURL` overrides and proxies are ignored; no retries or cache. A hard
10-second timeout bounds the whole retrieval even if the transport ignores abort;
cancellation stays invisible; timeout, network failure, and HTTP 5xx map to `unavailable`.
The transport is injected at composition (runtime `fetch`).

**Failures** — fixed safe English strings; a first-retrieval failure shows the failed
pill, later failures keep the balance stale with the message.

| Condition                                                                       | Modal message                                                             | Code                              |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------- |
| No usable credential                                                            | `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.` | `deepseek.credential_missing` |
| HTTP 401/403                                                                    | `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.` | `deepseek.credential_rejected` |
| HTTP 402                                                                        | `DeepSeek reports insufficient balance.`                                  | `deepseek.insufficient_balance`   |
| HTTP 429                                                                        | `DeepSeek rate limit reached. Try again later.`                           | `deepseek.rate_limited`           |
| Timeout, network failure, HTTP 5xx                                              | `DeepSeek is temporarily unavailable. Try again later.`                   | `deepseek.unavailable`            |
| Non-JSON body on HTTP 200 (empty, HTML, text, parse failure)                    | `DeepSeek returned a response that was not valid JSON.`                   | `deepseek.invalid_json`           |
| Other HTTP status (100–599, outside the recognized set)                         | `DeepSeek returned unexpected HTTP status N.`                             | `deepseek.unexpected_status`      |
| Malformed/unrecognized balance data (invalid amount/currency, duplicates, empty list) | `DeepSeek returned an unexpected balance response.`                 | `deepseek.unexpected_response`    |

HTTP 402 is a failure; in-band `is_available: false` is the loaded `Insufficient balance`
state. Unknown thrown values map to the generic fallback
`Subscription data could not be retrieved.` Keys, headers, raw bodies, and stack traces
never surface.

References: [Get User Balance](https://api-docs.deepseek.com/api/get-user-balance),
[Error Codes](https://api-docs.deepseek.com/quick_start/error_codes/),
[Integrate with OpenCode](https://api-docs.deepseek.com/quick_start/agent_integrations/opencode/).

### Z.AI Coding Plan (`zai-coding-plan`)

Personal GLM Coding Plan subscriptions (Lite/Pro/Max), metered in credits over rolling
5-hour and weekly windows. Z.AI's pay-as-you-go `zai` provider and proxies stay hidden;
Team plans are not supported and not specially detected — an unrecognized tier displays
under the generic `GLM Coding Plan` title. The quota service is undocumented and has
drifted, so every unrecognized response shape fails safely as an unexpected response.

**Pill and details**

- Pill: `5h usage: <N>%` — the reported 5-hour percentage as-is (`5h usage: 4%`,
  `5h usage: 4.5%`); the weekly window never appears in the pill.
- Details title: `GLM Coding Plan Lite|Pro|Max`; unknown or missing tier shows the generic
  `GLM Coding Plan`.
- Details: the mandatory 5-hour block plus, when reported, the weekly block; credits group
  thousands with commas; reset lines pair a relative countdown with an absolute UTC
  instant (no `Intl`):

```text
5-hour window
Used: 98 / 2,000 credits (4%)
Resets in 2h 15m (2026-12-14 19:34 UTC)

Weekly window
Used: 1,757 / 10,000 credits (17%)
Resets in 2d 5h 18m (2026-12-16 22:37 UTC)
```

The countdown reflects the last successful retrieval and updates at the refresh cadence
(no live ticking); under a minute to reset it shows only the absolute time.

**Strict response validation** — outcomes classify envelope-first:

- success requires `success: true` and `code: 200`;
- envelope `1000` or HTTP 401/403 → key rejected; `1113` → no personal plan; both are
  recognized regardless of `success`; any other validated numeric envelope code (≠ `200`)
  is reported verbatim as the provider error code; missing, non-numeric, or out-of-range
  codes and every unrecognized shape are the frozen unexpected response;
- `data.limits` is a non-empty array; only `CREDIT_LIMIT` entries with windows
  `{unit: 3, number: 5}` (5 hours) and `{unit: 6, number: 1}` (weekly) are recognized,
  other entries ignored;
- the 5-hour entry is mandatory; a duplicated or damaged recognized entry (any of
  `usage`, `currentValue`, `remaining`, `percentage`, `nextResetTime` missing, non-numeric,
  or negative) fails the whole retrieval; the optional weekly entry must be well-formed;
- out-of-range values (percentage > 100, used > allowance) display as reported; unknown
  fields are ignored. Legacy token/time entries fail safely as unexpected responses.

**Credentials and request** — the active credential of `zai-coding-plan` (connect-flow API
key, no OAuth), resolved per retrieval through the same chain as DeepSeek; nothing cached.
Fixed request: `GET https://api.z.ai/api/monitor/usage/quota/limit` with the raw key
(`Authorization: <apiKey>`, no `Bearer`), `Accept-Language: en-US,en`,
`Content-Type: application/json`; `settings.baseURL` and proxies are ignored; hard
10-second timeout; no retries or cache. Provider failure descriptions are never surfaced;
keys, headers, and raw bodies never reach UI, RPC, errors, or logs.

**Failures**

| Condition                                              | Modal message                                                                   | Code                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------- | --------------------------------------- |
| No usable credential                                   | `Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_missing` |
| Envelope `1000` or HTTP 401/403                        | `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_rejected` |
| Envelope `1113`                                        | `The API key is not associated with a GLM Coding Plan.`                         | `zai-coding-plan.no_plan`               |
| HTTP 429                                               | `Z.AI rate limit reached. Try again later.`                                     | `zai-coding-plan.rate_limited`          |
| Timeout, network failure, HTTP 5xx                     | `Z.AI is temporarily unavailable. Try again later.`                             | `zai-coding-plan.unavailable`           |
| Envelope error code inside HTTP 200 (validated number, not `1000`/`1113`/`200`) | `Z.AI reported error code N for the usage request.`     | `zai-coding-plan.provider_error_code`   |
| Non-JSON body on HTTP 200 (empty, HTML, text, parse failure) | `Z.AI returned a response that was not valid JSON.`                   | `zai-coding-plan.invalid_json`          |
| Other HTTP status (100–599, outside the recognized set) | `Z.AI returned unexpected HTTP status N.`                                     | `zai-coding-plan.unexpected_status`     |
| Malformed/unrecognized response structure; missing, non-numeric, or out-of-range envelope code | `Z.AI returned an unexpected usage response.` | `zai-coding-plan.unexpected_response`  |

References: [GLM Coding Plan Overview](https://docs.z.ai/devpack/overview),
[Integrate Z.AI with OpenCode](https://docs.z.ai/devpack/tool/opencode).

### Moonshot AI (`moonshotai`, `moonshotai-cn`)

One shared adapter instantiated twice: `moonshotai` (global Open Platform) and
`moonshotai-cn` (China). Platform isolation is structural — each instance contacts only
its own endpoint with its own credential, so a global key never reaches the China service
and vice versa. Pay-as-you-go balance; the plugin never invents subscription concepts.

**Pill and details**

- Sufficient: the available balance rounded to two decimals — arithmetic rounding, halves
  away from zero on the reported decimal (`2.123456` → `$2.12`, `2.1` → `$2.10`) — with
  the platform symbol (`$49.59` / `¥49.59`).
- Insufficient (the displayed balance is `0.00`, i.e. the reported balance rounds to at
  most zero — the boundary at which inference calls fail): exactly `Insufficient balance`,
  a loaded openable state. The verdict derives from the same rounded figure that is
  displayed, so display and verdict never disagree.
- Details: platform currency heading, three labelled rounded lines, one sufficiency line
  from the rounded available balance:

```text
USD
Available balance: $49.59
Voucher balance: $46.59
Cash balance: $3.00

Sufficient for API calls: Yes
```

China renders `CNY`/`¥` and never the global currency or figures. Negative amounts keep
the minus before the symbol (`-$2.50` from `-2.5`); an amount rounding to zero loses it.
No trailing newline, no adapter title.

**Strict response validation** — a payload is a plain object whose `code` is a validated
numeric envelope code: `0` is the documented success code; any other validated number is
reported verbatim (`<Name> reported error code N …`). Success further requires a
plain-object `data` with finite JSON-number `available_balance`, `voucher_balance`,
`cash_balance` (any sign; a string figure fails). A missing, non-numeric, out-of-range,
or success code with unusable figures — and every unrecognized shape — is the frozen
unexpected response. `scode`, `status`, and unknown fields are ignored. Values are
carried as reported; rounding happens only at render time.

**Credentials and request** — each instance resolves its own provider's active credential
per retrieval (stored key or `MOONSHOT_API_KEY`); nothing cached or persisted. Fixed
request: `GET https://api.moonshot.ai/v1/users/me/balance` or
`GET https://api.moonshot.cn/v1/users/me/balance` with `Authorization: Bearer <apiKey>`
and `Accept: application/json`; overrides and proxies are ignored; no retries or cache;
hard 10-second timeout; injected transport (runtime `fetch`).

**Failures** — `<Name>` is `Moonshot AI` or `Moonshot AI (China)`.

| Condition                                            | Modal message                                                                | Code                                   |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------- |
| No usable credential                                 | `<Name> API key is not configured. Connect the <Name> provider in OpenCode.` | `moonshotai[-cn].credential_missing`   |
| HTTP 401/403 (incl. cross-platform key mismatch)     | `<Name> rejected the API key. Reconnect the <Name> provider in OpenCode.`    | `moonshotai[-cn].credential_rejected`  |
| HTTP 429                                             | `<Name> rate limit reached. Try again later.`                                | `moonshotai[-cn].rate_limited`         |
| Timeout, network failure, HTTP 5xx                   | `<Name> is temporarily unavailable. Try again later.`                        | `moonshotai[-cn].unavailable`          |
| Envelope error code inside HTTP 200 (validated number ≠ `0`) | `<Name> reported error code N for the balance request.`              | `moonshotai[-cn].provider_error_code`  |
| Non-JSON body on HTTP 200 (empty, HTML, text, parse failure) | `<Name> returned a response that was not valid JSON.`                | `moonshotai[-cn].invalid_json`         |
| Other HTTP status (100–599, outside the recognized set) | `<Name> returned unexpected HTTP status N.`                              | `moonshotai[-cn].unexpected_status`    |
| Malformed envelope/figures; missing, non-numeric, or out-of-range code | `<Name> returned an unexpected balance response.`        | `moonshotai[-cn].unexpected_response`  |

There is no HTTP 402 kind: a low balance arrives as in-band data
(`available_balance <= 0` → loaded `Insufficient balance`).

References: [global balance endpoint](https://platform.moonshot.ai/docs/api/balance),
[China balance endpoint](https://platform.moonshot.cn/docs/api/balance),
[platform errors](https://platform.kimi.ai/docs/api/errors.md).

## Features

### Pill

- Shown only for the routed session's selected model when its `providerID` has an adapter;
  hidden otherwise, with no status requests or refresh timers.
- A target switch (session, model, variant, provider) disposes the previous target:
  in-flight requests abort, timers cancel, late responses are ignored, no snapshot reuse.
- Labels stay on one line (the host truncates); loading, failed, and stale pills respond
  to click as well as Enter/Space.

| State      | Pill label               | Visual                          | Activation                                              |
| ---------- | ------------------------ | ------------------------------- | ------------------------------------------------------- |
| Hidden     | no pill                  | —                               | —                                                       |
| Retrieving | `Retrieving data...`     | `status` icon                   | does nothing (no dialog)                                |
| Loaded     | adapter `pillText`       | `status` icon                   | opens the details dialog                                |
| Failed     | `Failed to get data!`    | `circle-x`, danger tone         | opens the error dialog                                  |
| Stale      | last successful `pillText` | `circle-exclamation`, warning | opens details + error + last-successful-update note     |

### Details dialog

- Loaded: adapter-supplied title (e.g. `GLM Coding Plan Lite`) or generic
  `Subscription status`; body is `detailText` as plain text with wrapping.
- Failed: title `Subscription data unavailable`; body is the safe message, or
  `Subscription data could not be retrieved.` when empty.
- Stale: adapter title or `Subscription status (stale)`; body is the last successful
  `detailText`, then the error reason, then `Last successful update: <localized time>`,
  blank-line separated.
- An open dialog updates in place on refresh without closing. Closes via `Close`, Escape,
  outside click, or a target change; never opens while retrieving.
- A `Refresh` control in the footer (next to `Close`, which keeps focus) triggers an
  immediate retrieval in every openable state. While the request runs, the dialog stays
  open with its content frozen and the control shows `Refreshing...` and cannot be
  clicked; the pill keeps its previous appearance until the outcome arrives.
- Focus: the Close button first; on close, focus returns to the pill if still mounted,
  else the prompt input; teardown closes without restoring focus.

### Refresh scheduling

- Immediate retrieval on activation, then every 180 seconds by default; single-flight —
  the next refresh schedules after the current one settles.
- The dialog's `Refresh` control starts an extra immediate retrieval on demand (single
  flight with scheduled refreshes); the next scheduled refresh is measured from its
  completion.
- Changing the interval reschedules the pending refresh without an app restart.
- After a successful load, a failed refresh keeps the text stale with the error reason; a
  first-retrieval failure shows `Failed to get data!`.
- Cancellation is never a visible failure. `Clock`, `Scheduler`, and `IntervalReader` are
  injected; the controller owns no timers directly.

### Configuration

The refresh interval is the plugin option `refreshIntervalSeconds` in the user's
opencode.json(c) — there is no settings page, and the plugin persists nothing:

```jsonc
{ "plugins": [{ "package": "opencode-limits-pill",
                "options": { "refreshIntervalSeconds": 90 } }] }
```

- Default 180 s; accepted values are whole seconds 30–3600. Missing, malformed, or
  out-of-range values silently normalize to 180 s — no error is shown anywhere.
- The value is read once when a window starts; a change applies from the next app start.
- User-owned configuration survives plugin updates and desktop-app upgrades by
  construction. Interval customizations stored by release 0.5.x in the old host store are
  not carried over — re-state the option.

### Install, update, remove

```bash
opencode2 plugin add opencode-limits-pill
opencode2 plugin update opencode-limits-pill
opencode2 plugin remove opencode-limits-pill
```

Published on npm as
[opencode-limits-pill](https://www.npmjs.com/package/opencode-limits-pill). `add` installs
both plugin halves; `update` replaces code while keeping user configuration
(opencode.json(c) options) and at most one pill and refresh schedule per window; `remove`
leaves no pill, dialog, or background refresh. Supported platform: **OpenCode Desktop
2.6.3** (Psychoscript GUI contract 1.21 via `@opencode/plugin@2.6.3`). Earlier OpenCode
Desktop 2.6.x releases (2.6.0–2.6.2) are not supported by this release: stay on the
published 0.6.0 line there (pin the install). OpenCode Desktop 2.5.1: stay on the
published 0.5.x line (pin the install).

## Architecture

```text
src/core       framework-free contracts, state machine, controller, settings, error mapping
src/rpc.ts     shared typed RPC contract (StatusRpc)
src/providers  built-in production catalog and the DeepSeek / Z.AI Coding Plan / Moonshot adapters
src/server     plugin setup, registry, status service, OpenCode credential resolver, RPC host
src/gui        Psychoscript window half (TypeScript, emitted to dist/gui): pill projection,
               dialog, RPC client, runtime composition
```

Package exports: `.` → server plugin `opencode-limits-pill`; `./rpc` → typed `StatusRpc`;
`./gui-experimental` → the Psychoscript manifest file `dist/gui/plugin.toml` (the plugin
folder holds the emitted plain-CommonJS window half and the reused core modules).

`bun run depcruise` (`.dependency-cruiser.cjs`) enforces: no cycles; `core` imports no
GUI, server, providers, RPC, Solid, OpenCode SDK, Effect, or Electron; `gui` never imports
`server` or `providers`; `server` never imports `gui`; `providers` depend only on `core`
and their own files; `rpc.ts` imports no implementations.

The TUI has no plugin part. The server registers `listProviders` and `fetchStatus` via
`StatusRpc`; the GUI discovers the catalog, decodes responses with canonical decoders, and
requests status only for the active supported provider. Module docs:
[core](src/core/README.md), [server](src/server/README.md), [gui](src/gui/README.md),
[providers](src/providers/README.md).

## Local testing

### Against a connected account

```bash
bun run build
```

Point the global `opencode.json(c)` at this repository:

```jsonc
{
  "plugins": [{ "package": "/absolute/path/to/opencode-limits-pill" }]
}
```

Restart OpenCode Desktop, connect the official provider, select its model, and follow the
provider quickstart: DeepSeek
[specs/002-deepseek-balance-adapter/quickstart.md](specs/002-deepseek-balance-adapter/quickstart.md),
Z.AI
[specs/003-zai-coding-plan-adapter/quickstart.md](specs/003-zai-coding-plan-adapter/quickstart.md),
Moonshot
[specs/004-moonshot-balance-adapters/quickstart.md](specs/004-moonshot-balance-adapters/quickstart.md).
Never paste a real API key into logs, issues, or chat.

### Fixture adapter

```bash
bun run build
bun run fixtures:build # generates tests/fixtures/plugin
```

Add it to `opencode.json(c)`:

```jsonc
{
  "plugins": [
    {
      "package": "/absolute/path/to/opencode-limits-pill/tests/fixtures/plugin",
      "options": {
        "providerID": "zai-coding-plan",
        "mode": "success",
        "pillText": "42% left",
        "detailText": "Hourly limit: 42% remaining\nResets in 35 minutes"
      }
    }
  ]
}
```

Options: `providerID` (exact match), `mode` (`success`, `fail`, `slow`, `fail-once`,
`fail-after-success`), `pillText`, `detailText`, `errorMessage`, optional `slowMs`
(default 1000), optional `secret` for leak checks. Full matrix:
[specs/001-provider-limits-pill/quickstart.md](specs/001-provider-limits-pill/quickstart.md).

## Development

Requirements: Node.js >= 22.12, Bun 1.4.5, OpenCode Desktop 2.6.3 for manual checks.

```bash
bun install
bun run verify                        # typecheck (server + window half), Biome,
                                      # dependency-cruiser, Vitest, Psychoscript emit
bun run pack:check                    # exports + npm tarball contents
bun run fixtures:build                # tests/fixtures/plugin for manual validation
bun run lifecycle:check <specifier>   # add/list/update/remove (needs opencode2 on PATH)
```

Individual scripts: `typecheck`, `lint`, `depcruise`, `test`, `build`. `pack:check`
requires the emitted `dist/gui` folder (`plugin.toml` + the window half) and fails if the
legacy `dist/gui-experimental.cjs` bundle reappears; `lifecycle:check` accepts a specifier
or `OPENCODE_PLUGIN_SPECIFIER`.

Test layout: `tests/contract/` (shared adapter contract suite + per-provider coverage);
`tests/unit/core|server|providers` and `tests/unit/gui` (window-half runtime: ids drift
guard, options validation, status client, pill projection, controller runtime, dialog
render, scheduler); `tests/helpers/` (deterministic fakes, including the fake UI library
for the Psychoscript renderers). The package guard (`pack:check`) requires the server
entry, RPC, the emitted Psychoscript plugin folder, and built-in adapter files, rejects
the legacy GUI bundle, `tests/`, `specs/`, `scripts/`, `.specify/`, fixtures, and
unexpected adapters from the tarball.

### Verification state

- **010 (provider failure reasons)**: the catch-all `unexpected_response` split into three
  safe, exact reasons — provider-reported envelope error codes inside HTTP 200 are now
  visible (`Z.AI reported error code N for the usage request.`, `<Name> reported error code
  N for the balance request.`), non-JSON bodies and unexpected HTTP statuses have their own
  messages and codes (`*.invalid_json`, `*.unexpected_status`; status interpolated only
  within 100–599, envelope codes only 0–999999, else the frozen structural text).
  Pill labels/states, dedicated causes, and frozen structural texts unchanged; contract
  suite asserts every documented reason byte-for-byte. All automated gates pass
  (`bun run verify`, `pack:check`); package 0.7.0 → 0.8.0. Same host target: Desktop 2.6.3.

- **008 (codebase review and hardening)**: behavior-preserving full-codebase review recorded
  in a dispositioned findings register
  ([specs/008 findings](specs/008-codebase-review-hardening/findings.md)) — 100% of modules
  verdict-ed; eight findings, all fixed or justified. Fixes: the single Biome warning
  eliminated in code (host contract default aligned to `[]`), unused `effect` devDependency
  removed, shared `createAbortError`/`isPlainRecord`/retrieval guard extracted into core
  (`decode.ts`, `retrieval-guard.ts`), one status client in the window composition root.
  Failure-matrix verification found zero coverage gaps and zero reliability defects.
  Optimization: Vitest isolation disabled (test phase 852 → ~330 ms, three green reruns;
  whole verify 3.02 → 2.47 s); package-size and incremental-typecheck candidates evaluated
  and rejected with recorded reasons. All gates pass in one run with zero warnings
  (FR-005: suppressions forbidden); no documented behavior changed.

- **009 (OpenCode Desktop 2.6.3 compatibility)**: host-contract dependency moved to
  `@opencode/plugin@2.6.3`; supported-platform statement narrowed to Desktop 2.6.3 only —
  earlier Desktop 2.6.x stays on the published 0.6.0 line (pinned), Desktop 2.5.1 on the
  0.5.x line. The 2.6.0 → 2.6.3 upgrade was verified payload-identical by npm tarball
  diff (`dist/**` and `gui-experimental/**` byte-equal; only version metadata and
  `@opencode/*` sibling pins move; `effect` stays 4.1.0 —
  [specs/009 research §R1/§R8](specs/009-opencode-2.6.2-compat/research.md)). All
  automated gates pass with zero source edits and zero skipped checks (`bun run verify`
  — 481/481 tests, `pack:check` 69 files, `fixtures:build`); package 0.6.0 → 0.7.0.
  Target platform: OpenCode Desktop 2.6.3 only.

- **007 (OpenCode Desktop 2.6.0 compatibility)**: window half rewritten as a Psychoscript
  plugin (`dist/gui`: `plugin.toml` contract 1.21 + emitted window half), server half kept
  on `@opencode/plugin@2.6.0`, refresh interval moved to the opencode.json(c) option
  `refreshIntervalSeconds`. All automated gates pass (`bun run verify`, `pack:check`,
  `fixtures:build`); Desktop manual validation completed 2026-12-17 on OpenCode Desktop
  2.6.1 (auto-updated from 2.6.0; contract 1.21 unchanged) — quickstart success checklist
  SC-001–SC-006 all pass
  ([specs/007 quickstart](specs/007-opencode-2.6.0-compat/quickstart.md)). Convergence
  tasks T035–T037 (fixture runtime repair, README scripts paragraph, contract shim) are
  implemented and green. Target platform: OpenCode Desktop 2.6.0 only (FR-014).

- All automated gates pass (`verify`, `pack:check`, `fixtures:build`).
- DeepSeek live validation is a documented manual step
  ([specs/002](specs/002-deepseek-balance-adapter/quickstart.md)); automated tests use
  deterministic doubles.
- Z.AI live validation has not been performed yet
  ([specs/003](specs/003-zai-coding-plan-adapter/quickstart.md)); tests use doubles and a
  live-shape fixture.
- Moonshot live validation was performed on 2026-12-14 with an official `moonshotai` key:
  the real endpoint returned `available_balance 4.9495897`, rendered as `$4.95` with the
  rounded `USD` breakdown and `Sufficient for API calls: Yes`; the cross-platform key
  mismatch produced China's `credential_rejected`, a missing China credential produced
  `credential_missing`, and the key never surfaced
  ([specs/004](specs/004-moonshot-balance-adapters/quickstart.md)). The China success path
  remains a manual step (no `moonshotai-cn` key); the Desktop pill check passed on
  2026-12-14. Automated tests use deterministic doubles over both platforms.
- Foundation Desktop validation is recorded in
  [specs/001](specs/001-provider-limits-pill/quickstart.md); the native lifecycle was
  verified on 2026-12-14 against `opencode-limits-pill@0.1.0` (same quickstart, §8), and
  all [001 tasks](specs/001-provider-limits-pill/tasks.md) are complete.

## License

MIT
