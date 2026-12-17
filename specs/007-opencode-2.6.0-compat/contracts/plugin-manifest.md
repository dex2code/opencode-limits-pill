# Contract: plugin.toml manifest (Psychoscript GUI)

Feature: `/specs/007-opencode-2.6.0-compat/spec.md` · Date: 2026-12-17

Authoritative schema: `@opencode/plugin@2.6.0`, `gui-experimental/plugin.schema.json`
("OpenCode plugin manifest (contract 1.21)"). This document fixes the values this plugin
publishes and the resolution rules the host applies to them.

## Published manifest — `dist/gui/plugin.toml`

```toml
id = "opencode-limits-pill"
name = "Subscription Limits"
version = "0.6.0"            # kept equal to package.json version
contract = "1.21"
description = "Provider-aware subscription and balance pill for the session composer."

entry = "gui/init.js"

license = "MIT"
```

No `stores` and no `settings_search`: the refresh interval is a plugin option in
opencode.json(c) (`refreshIntervalSeconds` via `ctx.options`), not a host store
(research R7); no settings page exists. (Exact `license` TOML shape — top-level SPDX string
vs table — settled at implementation; the schema accepts the string form.)

`capabilities = ["server-write"]`: `Server.RpcAsync` — the window half's only path to its
server half's plugin RPC — is privileged since contract 1.20 (default-deny for third-party
plugins). Without the declaration every RPC call is denied, the catalog bootstrap's
`void`-ed promise rejects silently, the catalog stays empty, and the pill stays hidden
while the plugin row still shows "On". Observed 2026-12-17, host 2.6.1.

## Field semantics the plugin relies on

| Field | Contract |
|---|---|
| `id` | Matches the server half's `Plugin.define({ id })`; prefixes the settings-row search id and this plugin's dialogs/popovers ("its id within the plugin"). |
| `contract` | The window half is written against host contract 1.21 (`plugin.contract` at runtime must equal it; a mismatch is an implementation bug, not a runtime branch). |
| `entry` | `gui/init.js` (emitted from `src/gui/init.ts`), exporting `module.exports = plugin.defineWindow(setup)`. No `app` key: the plugin has no app half; the network half is the npm package's server plugin. |
| `capabilities` | `["server-write"]`: `Server.RpcAsync` is privileged since 1.20 and the window half's whole data path (catalog bootstrap, fetchStatus) goes through it. Everything else (Dialog, Sessions, Composer reads, contributions) stays read-only default. |
| `stores` / `settings_search` | Not declared: no host stores are used (the interval is an opencode.json(c) option) and no settings page exists (research R7). |
| `capabilities` | `["server-write"]` (see above): `Server.RpcAsync` needs it; the rest of the half performs no process, network, workspace-write, or secrets calls. |

## Host entrypoint resolution (verified, `dist/host.d.ts`)

- The package export `"./gui-experimental"` must point at the manifest **file**
  (`./dist/gui/plugin.toml`). The resolver resolves the export with
  `Bun.resolveSync(<name>/gui-experimental, <plugin dir>)` and classifies the result in
  `classifyGui` only if it is a regular file (`statSync().isFile()`); a file named
  `plugin.toml` becomes `{format: "psychoscript", manifest}`.
- A directory target (`./dist/gui`, with or without a trailing slash) never resolves:
  Bun rejects directory export targets with `ERR_MODULE_NOT_FOUND: Cannot find package
  '<name>' …`, which the host logs as `ignoring invalid ./gui-experimental export`.
  Observed in `opencode.log` (2026-12-17, host 2.6.1) and reproduced with Bun 1.4.5;
  the earlier "verified" directory claim here was checked against type definitions,
  not runtime.
- The window half is emitted at **ES2021**: the Psychoscript VM's parser rejects private
  class members (`#name`) — observed as a `Failed` plugin with `SyntaxError: Private
  class members (#name) are not supported` (Settings › Extensions › Plugins, host 2.6.1).
  `?.` / `??` parse fine and stay as-is; tsc lowers `#members` to WeakMaps.
- A `.cjs`/`.js` file at that export is classified `legacy-cjs` and loads with a host
  warning — forbidden by FR-002; the package guard (`bun run pack:check`) must fail if the
  old bundle reappears.
- `plugin.toml` in a local directory without `exports` is also accepted for local testing;
  the npm package always ships the export.

## Versioning

- `contract` is bumped only when the window half adopts a newer host contract; the bump is
  a breaking change of this plugin's platform support and follows the migration-path rule
  (constitution III).
- `version` tracks `package.json`; a mismatch fails `bun run pack:check`.
