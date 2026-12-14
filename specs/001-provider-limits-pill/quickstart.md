# Quickstart: Provider-Aware Subscription Limits Pill

**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)
**Contracts**: [provider-adapter.md](./contracts/provider-adapter.md),
[status-rpc.md](./contracts/status-rpc.md), [ui-state.md](./contracts/ui-state.md)

This is a validation guide, not an implementation. Run it after the implementation tasks
are complete.

## Prerequisites

- OpenCode Desktop 2.5.1 with the `opencode2` CLI available.
- Node.js >= 22.12 and Bun 1.4.5 (the local development versions used for this plan).
- A configured model/provider in OpenCode whose provider ID you can use for the test
  adapter.
- Network access for the initial dependency install; no provider API access is needed.

## 1. Install, typecheck, lint, and test

```bash
bun install
bun run verify
```

`verify` must run typecheck, Biome check, dependency-cruiser, unit/contract/UI tests, and
the production build. Expected: all commands pass, `dist/gui-experimental.cjs` exists.

## 2. Build the production package

```bash
bun run build
npm pack --dry-run
```

Expected package contents:

- `src/server/index.ts` and the server/RPC modules
- `src/rpc.ts`
- `src/gui/**`
- `dist/gui-experimental.cjs`
- `package.json`, `README.md`, `LICENSE`

No `tests/fixtures/**` or production provider adapter may be in the tarball.

## 3. Build and install the test fixture

The fixture is a separate local plugin package. It has a server entry with the test
adapter and reuses the production GUI bundle.

```bash
bun run fixtures:build
```

This generates `tests/fixtures/plugin/` with:

- `package.json` (`name: "opencode-limits-pill-fixture"`)
- `server.js`
- `gui-experimental.cjs`

Add it to the global `opencode.json(c)`:

```jsonc
{
  "plugins": [
    {
      "package": "/absolute/path/to/opencode-limits-pill/tests/fixtures/plugin",
      "options": {
        "providerID": "<provider-id>",
        "mode": "success",
        "pillText": "42% left",
        "detailText": "Hourly limit: 42% remaining\nResets in 35 minutes",
        "errorMessage": "Simulated provider failure"
      }
    }
  ]
}
```

`providerID` must exactly match the active model's provider ID. `mode` accepts
`success`, `fail`, `slow`, `fail-once`, and `fail-after-success`; `fail-once` fails the
first attempt and then succeeds, and `fail-after-success` succeeds once, fails the second
attempt, and then succeeds. The fixture adapter records each fetch attempt and exposes a
test-only `attemptCount()` accessor for the US3 tests. Changing the options reloads the
plugin.

## 4. Validate the state matrix

The closed matrix is defined in [contracts/ui-state.md](./contracts/ui-state.md#state-matrix);
the table below maps each manual check to it. Use OpenCode Desktop and switch to a model
whose provider ID matches the fixture.

| Scenario | Action | Expected |
|----------|--------|----------|
| Retrieving | Select the fixture provider's model | Pill shows `Retrieving data...`; clicking does nothing; no dialog |
| Loaded | Wait for the fixture response | Pill shows `42% left`; clicking opens the details dialog with the detail text |
| Dialog close | Press Escape, click outside, press the close control | Dialog closes; focus moves to the pill for the current target |
| Keyboard activation | Focus the pill in loaded, failed, and stale; press Enter, then Space | Dialog opens with the same content as a mouse click |
| Keyboard no-op | Focus the pill in retrieving; press Enter or Space | No dialog opens |
| Focus target change (same session) | Open the dialog, then switch to another supported provider in the same session | Dialog closes; focus moves to the new pill, which shows `Retrieving data...` |
| Focus after session switch | Open the dialog, then switch to another supported session | Dialog closes; focus moves to the prompt input; the new pill shows `Retrieving data...` |
| Focus fallback | Open the dialog, then switch to an unsupported provider | Dialog closes; focus moves to the prompt input |
| First failure | Set `mode: "fail"` and reload/select the model | Pill shows `Failed to get data!`; clicking opens the error dialog |
| Missing error details | Set `mode: "fail"` with an empty `errorMessage` | Failed dialog shows `Subscription data could not be retrieved.` |
| Retry success | Set `mode: "fail-once"` before loading; wait for the next interval | First pill shows `Failed to get data!`; the next interval moves it to loaded without changing options; an open error dialog updates to details |
| Stale | Set `mode: "fail-after-success"` before loading; wait for the second refresh | First load succeeds; the second refresh marks the pill stale; dialog shows detail text, error reason, and the last successful time |
| Stale recovery | Wait for the next refresh after the stale cycle | Stale indication clears; fresh text appears without changing options |
| Unknown provider | Switch to a provider without a fixture adapter | Pill disappears; no error is shown |
| No model | Open a subagent session, where the composer model is `undefined` | No pill is shown; no error is presented |
| Stateless switch | Switch fixture provider A -> unknown -> fixture provider A in a new session | No content from A appears for the unknown provider; A starts at `Retrieving data...` again; supported A -> supported B is covered by the T020 unit test |
| Same provider, new model | Switch to another model of the same provider | New retrieval starts; no previous snapshot is reused |
| Long text | Set a very long `pillText`/`detailText` | Pill stays one line with truncation; pill height and composer bounding box (width/height/position) match the no-pill baseline; dialog wraps/scrolls |

### Responsiveness and stress

| Check | Action | Expected |
|-------|--------|----------|
| Pill responsiveness | Select the fixture provider's session/model; measure from the selection event to the pill first becoming visible | Pill visible within 1 second |
| Dialog responsiveness | Open the dialog in loaded, failed, and stale with click, Enter, and Space; measure from activation to the dialog becoming visible | Dialog opens within 1 second |
| Switch stress | Perform 100 session/model switches, including rapid ones | No previous-provider content; each new pill starts at `Retrieving data...` |
| Interval tolerance | Keep the default 180 seconds and observe two refreshes | Refreshes occur at 180 s ±5 s |

## 5. Validate settings

1. Open Settings > Extensions/Plugins > Subscription limits.
2. Confirm the default interval is 180 seconds.
3. Set 60 and confirm the next refresh cycle uses 60 seconds.
4. Set `29`, `0`, `3601`, `1.5`, and an empty string. Each is rejected; the previous
   value remains.
5. Restart OpenCode Desktop and confirm the saved interval persists.
6. Update the plugin (step 6) and confirm the interval persists.
7. Remove and reinstall the plugin (step 6) and confirm the saved interval survives; a
   fresh install with no stored value starts at 180 seconds.

## 6. Validate native lifecycle

After publishing `opencode-limits-pill` to the registry used by the test environment:

```bash
opencode2 plugin add opencode-limits-pill
opencode2 plugin list
opencode2 plugin update opencode-limits-pill
opencode2 plugin remove opencode-limits-pill
opencode2 plugin list
```

Run the update once with a session active and the pill visible; confirm exactly one pill
and one refresh schedule.

Expected:

- `add` installs the package and makes the GUI available.
- `update` updates without losing the saved interval.
- `update` with an active session leaves exactly one pill and one refresh schedule.
- `remove` removes the plugin and leaves no pill, dialog, or refresh activity.
- Reinstall retains the saved interval (or starts at 180 when none was saved); OpenCode
  Desktop 2.5.1 retains the plugin-scoped store on removal (research D9).

The specification was amended on 2026-12-14 to accept that OpenCode Desktop 2.5.1 retains
the plugin-scoped `Store.global` on removal. Removal still must leave no runtime pill,
dialog, or refresh activity.

For a pre-publish lifecycle check, try a Git/file specifier accepted by
`opencode2 plugin add`; if it rejects local tarballs, use a prerelease registry and repeat
the commands above.

## 7. Troubleshooting

| Symptom | Check |
|---------|-------|
| GUI not loaded | OpenCode Desktop is 2.5.1-compatible; `@opencode/plugin` is 2.5.1; `dist/gui-experimental.cjs` exists; the package id is not reserved. |
| Pill never appears | The active model's `providerID` matches the fixture option; the fixture server is loaded; `listProviders` returns the ID. |
| Pill shows `Retrieving data...` forever | The fixture server or RPC is unreachable; inspect the plugin logs and the fixture package exports. |
| Dialog does not open | The pill is in `retrieving` (expected) or the host dialog API is unavailable in the target OpenCode version. |
| Settings do not persist | The store declaration is in `Plugin.define`; the value is written through `ctx.stores.settings`; the plugin id is stable. |
| Removal leaves settings | Expected in OpenCode Desktop 2.5.1: `Store.global` survives `plugin remove`; a reinstall retains the saved interval (research D9). |
| Native add fails | The package is published and the name `opencode-limits-pill` is available; use the exact specifier. |

## 8. Validation record

Recorded 2026-12-14 on macOS with Node.js 26.15.0, Bun 1.4.5, and the OpenCode 2.5.1 CLI.

### Automated gates

| Command | Result |
|---------|--------|
| `bun run verify` | PASS — typecheck, Biome, dependency-cruiser (26 modules, 0 violations), 19 test files, 106 tests, GUI build |
| `bun run pack:check` | PASS — 29 files; no `tests/`, `specs/`, `scripts/`, fixture, or production adapter entry |
| `bun run fixtures:build` | PASS — generated `tests/fixtures/plugin` with the production GUI bundle |

### Automated matrix coverage

- The pill projection and dialog lifecycle tests cover hidden, retrieving, loaded, failed,
  and stale states; the state matrix's allowed and forbidden dialog combinations are
  exercised. Retrieving has no `run`, so activation opens nothing.
- A runtime test switches 100 targets and ends with only the final provider's loaded text.
- Controller tests cover the 180-second default, 30–3600 validation, completion-to-start
  scheduling, single-flight requests, interval changes without a restart, and no schedule
  while hidden.
- The dialog test covers plain-text long content and wrapping; the pill test keeps long
  text on one line for the host to truncate.

### Manual Desktop validation (2026-12-14)

The maintainer installed the generated fixture package locally in OpenCode Desktop 2.5.1
through the global `plugins` entry (`tests/fixtures/plugin`, `providerID:
"zai-coding-plan"`) and reported all manual checks successful:

- **User Story 1 (T028):** hidden for an unknown provider, retrieving (`slow`), loaded,
  failed and fixed fallback, retry success (`fail-once`), stale and recovery
  (`fail-after-success`), no-model, long text, stateless switches, and same-provider new
  model. Pill visibility was within 1 second; 100-switch stress and the 180 s ±5 s
  interval tolerance passed; the pill stayed on one line without changing the composer
  bounding box.
- **User Story 2 (T035):** click, Enter, and Space activation in loaded/failed/stale;
  Enter/Space no-op while retrieving; initial dialog focus; close control, Escape, and
  outside click return focus to the pill; same-session model change closes the dialog and
  focuses the new pill; a session switch or unsupported provider moves focus to the
  prompt input; the open dialog updates on refresh.
- **User Story 3 and settings (non-lifecycle rows):** default 180 seconds; accepted
  values apply without restart; `29`, `0`, `3601`, `1.5`, and an empty value are rejected
  while the previous interval remains active; the saved interval survives an OpenCode
  Desktop restart.

Pass/fail results were reported by the maintainer; exact wall-clock sample values were
not recorded. The update/remove/reinstall and lifecycle rows tracked by T049 and T050 were
validated on 2026-12-14 against the published `opencode-limits-pill@0.1.0`; see
"Native lifecycle validation (2026-12-14)" below.

During manual validation `fetchStatus` failed with HTTP 500 and
`rpc.invalid_output`: OpenCode 2.5.1 disables JSON Schema `pattern` validation by default
and rejected the `pillText` pattern. The pattern was removed from the `StatusRpc` output
schema while the single-line rule remains enforced by the server and GUI core validators,
and a regression test was added in `tests/unit/server/plugin.test.ts`. After the fix the
live RPC returned:

```json
{"status":"loaded","pillText":"42% left","detailText":"Hourly limit: 42% remaining\nResets in 35 minutes"}
```

Store retention on removal is confirmed from the OpenCode 2.5.1 source and accepted by
the amended specification (research D9).

### Native lifecycle attempt (superseded)

A local Git specifier was tried in an isolated temporary HOME with a private service port.
`opencode2 plugin add git+file:///...` failed with `NpmInstallFailedError: git dep
preparation failed`; the CLI passed npm flags to an `opencode` command and reported
`Unrecognized flag: --force`, `--cache`, and other npm flags. The path was instead closed
by publishing to npm; see the next section.

### Native lifecycle validation (2026-12-14)

`opencode-limits-pill@0.1.0` was published to the public npm registry and the native
commands were run against it (`bun run verify` and `bun run pack:check` passed before
publish; `npm pack --dry-run` reported 38 files, 39.9 kB). npm's staged publishing showed
a public `0.0.0-stage` placeholder for about two minutes after the first publish before
`0.1.0` became `latest` (docs.npmjs.com/staged-publishing). Exact outputs:

- `opencode2 plugin add opencode-limits-pill` → `Plugin "opencode-limits-pill" installed
  and added to /Users/dexen/.config/opencode/opencode.jsonc`; the config gained the
  string entry `"plugins": ["opencode-limits-pill"]`.
- `opencode2 plugin list` → `opencode-limits-pill  0.1.0  opencode-limits-pill`. A list
  call issued immediately after `add` printed `No plugins found` once (the install races
  the list); every later call listed the plugin.
- `opencode2 plugin update opencode-limits-pill` → `No plugin updates available` (0.1.0 is
  the newest version); the plugin stays installed.
- `opencode2 plugin remove opencode-limits-pill` → `Plugin "opencode-limits-pill" removed
  from /Users/dexen/.config/opencode/opencode.jsonc`; the config returned to
  `"plugins": []` and `opencode2 plugin list` printed `No plugins found`.
- A reinstall with `opencode2 plugin add opencode-limits-pill` installed the package again
  and restored `"plugins": ["opencode-limits-pill"]`.

The maintainer then verified the running OpenCode Desktop application and reported
everything looks correct after the add/update/remove/reinstall cycle. The `Store.global`
retention finding is confirmed from the OpenCode 2.5.1 source and accepted by the
2026-12-14 specification amendment (research D9).
