# Quickstart: OpenCode Desktop 2.6.0 Compatibility

Feature: `/specs/007-opencode-2.6.0-compat/spec.md` · Date: 2026-12-17

Runnable validation for the compatibility update (SC-001…SC-006). References:
[contracts/plugin-manifest.md](./contracts/plugin-manifest.md),
[contracts/status-rpc.md](./contracts/status-rpc.md),
[contracts/gui-surface.md](./contracts/gui-surface.md),
[data-model.md](./data-model.md). Implementation details belong in `tasks.md`.

## Prerequisites

- Node.js >= 22.12, Bun 1.4.5.
- **OpenCode Desktop 2.6.0** (not 2.5.1 — FR-014) with its plugin console available
  (View → plugin console) for warning checks.
- Optional: one connected Moonshot (`moonshotai`) account for a live retrieval spot-check
  (existing precedent); everything else uses the fixture plugin.
- `opencode2` on `PATH` for the lifecycle script.

## Build and automated gates

```bash
bun install
bun run verify          # typecheck (server+core; gui sources against contract 1.21),
                        #   Biome, dependency-cruiser, Vitest, emit dist/gui/
bun run pack:check      # exports map + npm tarball: requires dist/gui/plugin.toml and
                        #   init.js; FAILS if a legacy gui-experimental .cjs reappears
bun run fixtures:build  # builds tests/fixtures/plugin (Psychoscript fixture)
```

Expected: all gates pass; `dist/gui/` contains `plugin.toml`, `init.js`, and the i18n
module; no `dist/gui-experimental.cjs`.

## Install against the repository (US1)

Point the global `opencode.json(c)` at this repository:

```jsonc
{ "plugins": [{ "package": "/absolute/path/to/opencode-limits-pill" }] }
```

Restart OpenCode Desktop 2.6.0. Expected: the plugin loads with **no** legacy-format
warnings in the plugin console or host logs (SC-003, FR-002). No settings page exists —
the interval is an opencode.json(c) option (§Configuration).

## Scenario matrix (fixture-driven, US1/US3)

Install the fixture plugin next to the real one
([specs/001-provider-limits-pill/quickstart.md](../001-provider-limits-pill/quickstart.md)
has the full options matrix):

```jsonc
{ "plugins": [{ "package": "/absolute/path/to/opencode-limits-pill/tests/fixtures/plugin",
  "options": { "providerID": "zai-coding-plan", "mode": "success",
               "pillText": "42% left", "detailText": "Hourly limit: 42% remaining" } }] }
```

Select a model of the fixture `providerID` and verify:

1. **States** — `success` → loaded pill with `42% left`; `fail` → `Failed to get data!`
   (danger); `fail-after-success` → retained text + warning tone; `slow` → `Retrieving
   data...` while in flight. Unsupported `providerID` → no pill, zero requests
   (FR-003, FR-009).
2. **Dialog** — activate the pill in loaded/failed/stale: the modal opens with the exact
   texts of the current release tables; Escape / outside click / `Close` dismiss it;
   activating while retrieving does nothing (FR-004).
3. **Refresh control** — in any openable state, `Refresh` freezes content, shows
   `Refreshing...`, is unclickable; on settle: success replaces data, failure adds the
   error + stale block with `Last successful update: <time>` (FR-005).
4. **Scheduling** — default 180 s cadence; a `fail-once` fixture recovers at the next
   tick; at most one request in flight (network tab / fixture log) (FR-005).
5. **Secrets** — fixture option `secret` never appears in UI, RPC output, errors, logs
   (FR-010).

## Configuration (FR-006)

The refresh interval is the plugin option `refreshIntervalSeconds` in opencode.json(c)
(whole seconds 30–3600; default 180):

```jsonc
{ "plugins": [{ "package": "…/opencode-limits-pill",
                "options": { "refreshIntervalSeconds": 60 } }] }
```

- Valid values (30, 90, 3600) are applied when the window starts — after an app restart;
  the fixture request cadence matches the configured value.
- Invalid values (`"45"` string, 45.5, -10, 20, 4000, missing) silently normalize to 180 s;
  no error is shown anywhere (SC-004 fallback leg).
- The value is user-owned configuration: it survives plugin updates and desktop-app
  upgrades by construction (FR-007).
- Interval customizations stored by release 0.5.x in the old host store are **not** carried
  over; re-state the interval as an option (documented, FR-007).

## Upgrade path on fresh 2.6.0 (US2 / SC-004 — per Clarifications 2026-12-17)

Configuration is user-owned, so retention is verified against the plugin-controlled legs:

1. Configure `refreshIntervalSeconds: 90`, install the plugin, then
   `opencode2 plugin update opencode-limits-pill` (or re-point and restart). Expected: the
   cadence is still 90 s in all runs (≥ 3 consecutive runs).
2. Remove the option (or set an invalid one), reinstall fresh. Expected: silent 180 s, no
   error anywhere.
3. A 0.5.x stored customization is not carried over (FR-007) — expected and documented; the
   desktop-app upgrade leg imposes no plugin-side migration.

## Lifecycle (US4)

```bash
bun run lifecycle:check opencode-limits-pill   # add / list / update / remove
```

Expected: add activates both halves; update replaces code, keeps the saved interval, and
leaves one pill and one schedule; remove leaves no pill, dialog, timer, or in-flight
request; reinstall restores function.

## Live spot-check (SC-006, optional)

With a connected `moonshotai` account, select its model: pill shows the rounded USD
balance matching the documented rendering; details show the `USD` breakdown and
sufficiency line ([specs/004-moonshot-balance-adapters/quickstart.md](../004-moonshot-balance-adapters/quickstart.md)).
Never paste a real API key into logs, issues, or chat.

## Success checklist

Validated 2026-12-17 on OpenCode Desktop 2.6.1 (auto-updated from 2.6.0 on the same day;
plugin contract 1.21 unchanged) by the user, against the live `zai-coding-plan` provider.

- [x] SC-001 pill ≤ 5 s after model selection (connected fixture/live provider)
- [x] SC-002 full matrix above passes with zero behavioral differences
- [x] SC-003 zero plugin-format warnings in console/logs
- [x] SC-004 configured interval retained across plugin update (≥ 3 runs); missing/invalid option → silent 180
- [x] SC-005 fresh install → loaded data ≤ 2 min using only the standard command
- [x] SC-006 provider displays/messages byte-identical (fixture matrix + live spot-check)
