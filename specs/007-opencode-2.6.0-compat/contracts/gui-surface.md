# Contract: GUI surface on OpenCode Desktop 2.6.0

Feature: `/specs/007-opencode-2.6.0-compat/spec.md` · Date: 2026-12-17

The window half's complete footprint on the host: contributions registered, services
consumed, ids, and interaction obligations. Authoritative types:
`@opencode/plugin@2.6.0`, `gui-experimental/opencode.d.ts` (contract 1.21).

## Contributions registered (all in `init.js` setup, composition root)

| Contribution | Id | Contract obligations |
|---|---|---|
| `AddComposerPill` | `"limits"` | `show(props: {sessionId, directory})` is **synchronous**; returns `ComposerPillView {label, icon?, tone?, title?, rows?}` or nothing (hidden). Redraws requested via the contribution's `Refresh()` after snapshot changes (research R5). No menu rows: activation opens the dialog (`run`). |
| `AddDialog` | `"details"` | `render(view, props)` synchronous; body shows the state projection (loaded / failed / stale per data model §5) with the `Refresh` control (busy: label `Refreshing...`, unclickable, content frozen) and `Close`. `onDismiss` handles Esc/outside click; the host owns placement, focus, and dismissal. Body text renders **one `ui.text` per line**: a multiline string in one node draws only its first line, and container props outside the contract (`scrollY`) collapse the body to a one-line scroll view — both observed 2026-12-17, host 2.6.1. |

No settings contributions: the refresh interval is a plugin option in opencode.json(c)
(research R7), not a settings-page row.

## Host services consumed

| Service | Use |
|---|---|
| `Sessions` | `Routed()` / `Get(sessionId)` → `Session.providerId`/`modelId` (target derivation); signals `RoutedChanged`, `Changed` drive target disposal/recreation. |
| `Composer` | `Model()` → composer-selected `providerId`/`modelId` when visible; change signals refresh the target. |
| `Server` | `RpcAsync("opencode-limits-pill", …)` for `listProviders`/`fetchStatus` ([status-rpc.md](./status-rpc.md)); async only, off the render path. |
| `ctx.options` | The plugin options snapshot at window start: `refreshIntervalSeconds` (data model §2), validated/normalized by the core rules. |
| `Dialog` | `Open("details", {reason})` / `Close()` / `IsOpen` — dialog lifecycle; host-owned Esc/outside-click/focus. |
| `task` / ambient timers | `Clock`/`Scheduler` adapters for refresh scheduling; `task.signal` auto-aborts on reload/disable/window-close (research R9). |
| `console` | diagnostics only; never secrets, headers, keys, or raw provider bodies (FR-010). |

## Interaction obligations (spec-mandated, host-mapped)

Behavioral canon lives in data-model.md §5 and spec.md FR-003–FR-005; this section only maps those obligations onto host contributions and must not introduce new ones.

- Pill states: hidden / retrieving (`Retrieving data...`) / loaded (adapter `pillText`) /
  failed (`Failed to get data!`, danger tone) / stale (last `pillText`, warning tone);
  activation opens the dialog in loaded/failed/stale, does nothing while retrieving;
  labels stay one line (host truncates).
- Target switch (session, model, variant, provider): dispose previous target — abort
  in-flight, cancel timers, ignore late responses, no snapshot reuse.
- Refresh scheduling: immediate on activation, then every interval (default 180 s,
  single-flight); the interval is read once at window start and a change applies from the
  next app start (research R7); manual `Refresh` freezes content, next schedule measured
  from completion.
- Secrets: the window half holds none and requests no privileged capabilities; keys never
  reach UI, RPC output, errors, or logs.

## Strings (fixed English, `src/gui/i18n/en.ts`, ported unchanged)

Pill labels, dialog titles/bodies, error messages, settings texts — byte-identical to the
current release (FR-008); see `README.md` provider tables for the canonical texts.
