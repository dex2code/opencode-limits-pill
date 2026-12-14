# opencode-limits-pill

A provider-aware subscription limits pill for OpenCode Desktop. The pill sits above the
prompt input, shows normalized short status for the active model's provider, and opens a
details dialog with the provider's detailed text or a failure reason.

This stage ships the plugin foundation only: the adapter contract, registry, RPC, pill,
dialog, settings, and a non-production test adapter. It contains no production provider
adapters and makes no live provider API calls.

## Install

```bash
opencode2 plugin add opencode-limits-pill
```

The plugin becomes available in OpenCode Desktop without manual file changes. OpenCode
Desktop 2.5.1 is the supported version; the GUI API is experimental and is pinned through
`@opencode/plugin` 2.5.1.

## Update

```bash
opencode2 plugin update opencode-limits-pill
```

Updates preserve the saved refresh interval.

## Remove

```bash
opencode2 plugin remove opencode-limits-pill
```

Removal leaves no pill, dialog, or background refresh. OpenCode Desktop 2.5.1 retains the
plugin-scoped `Store.global` on `opencode2 plugin remove`, so a reinstall keeps the saved
refresh interval (or starts at the 180-second default when none was saved). Updates and
restarts preserve it as well (research D9).

## Settings

The **Subscription limits** page has one row, **Refresh interval**:

- default: 180 seconds;
- accepted values: whole seconds from 30 to 3600;
- invalid values are rejected and the previous interval stays active;
- the value applies without an application restart and persists across restarts, updates, and reinstalls (OpenCode Desktop 2.5.1 retains the plugin-scoped store; research D9).

## Supported providers

The production adapter catalog is empty in this stage. A provider adapter is a built-in
module under `src/providers/<provider-id>/` that returns display-ready `pillText` and
`detailText`. Adding one requires the module and one registration in
`src/providers/index.ts`; session tracking, pill rendering, dialog, settings, and refresh
code stay unchanged.

The test-only fixture adapter lives under `tests/fixtures/` and is never published.

## Development

```bash
bun install
bun run verify          # typecheck, Biome, dependency-cruiser, tests, GUI build
bun run fixtures:build  # generates tests/fixtures/plugin for manual validation
bun run pack:check      # checks exports and tarball contents
bun run lifecycle:check # runs add/list/update/remove against a specifier
```

`bun run verify` requires Node.js >= 22.12 and Bun 1.4.5. The GUI bundle is one CommonJS
file at `dist/gui-experimental.cjs`.

## Manual fixture validation

Build the production bundle, then generate the local fixture package:

```bash
bun run build
bun run fixtures:build
```

Add the generated `tests/fixtures/plugin` directory to the global `opencode.json(c)` with
the fixture's `providerID`, `mode`, `pillText`, `detailText`, and `errorMessage` options.
`mode` accepts `success`, `fail`, `slow`, `fail-once`, and `fail-after-success`. See
`specs/001-provider-limits-pill/quickstart.md` for the complete matrix.

## Architecture

```text
src/core       contracts, state machine, settings, scheduling ports
src/providers  built-in adapters (none in production yet)
src/server     registry, status service, RPC handlers
src/gui        pill, dialog, settings, RPC client, composition
src/rpc.ts     shared typed RPC contract
```

Dependencies point inward: `core <- providers/rpc/server/gui`. The GUI never imports the
server or provider modules; the server never imports the GUI. `bun run depcruise` enforces
the boundaries.

## License

MIT
