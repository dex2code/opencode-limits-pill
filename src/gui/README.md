# src/gui — Psychoscript window half

The desktop interface half for OpenCode Desktop 2.6.4: a Psychoscript plugin compiled from
TypeScript to plain CommonJS and emitted to `dist/gui/` (the plugin folder the host resolves
through the `./gui-experimental` export; contracts/plugin-manifest.md in
`specs/007-opencode-2.6.0-compat/`).

## Public entry point

- `init.ts` — the composition root: `module.exports = plugin.defineWindow(setup)`. It
  registers the composer pill (`AddComposerPill`) and the details dialog (`AddDialog`),
  reads `refreshIntervalSeconds` from `ctx.options`, wires the runtime, and starts every
  side effect. Nothing else in the module starts work.

## Files

- `ids.ts` — contract literals (plugin/contract/RPC ids, contribution ids, option key);
  drift-guarded against `src/rpc.ts` by `tests/unit/gui/ids.test.ts`.
- `ports.ts` — the narrow host ports (`StatusGateway`, `DialogPort`, `TargetSource`) and
  the options reader `configuredIntervalSeconds` (silent 180 normalization).
- `status-client.ts` — `ProviderStatusClient` over `StatusGateway`; canonical core
  decoders; every failure maps to the generic safe result.
- `target.ts` — target derivation (`deriveTarget`), the synchronous `StatusSnapshot`, and
  `SubscriptionRuntime` (keyed controllers per target, per-window scope — spec FR-016).
- `pill.ts` — `SubscriptionState` → pill projection (five states, data-model.md §5).
- `dialog.ts` — details/error dialog body (memoized per snapshot revision; Refresh control
  freezes content while in flight).
- `scheduler.ts` — `Clock`/`Scheduler` adapters over the host's frame-clock timers.
- `i18n/en.ts` — fixed English strings, byte-identical to the current release (SC-006).
- `contract.d.ts` — hand-curated ambient surface of the Psychoscript contract (globals
  only; it deliberately declares no `@opencode/plugin` module so the server half keeps its
  real types — see the file header).

## Boundaries

- Imports only `src/core` and its own files; host access goes through the ports above,
  injected at the composition root. Enforced by `.dependency-cruiser.cjs`
  (`gui-imports-only-core-and-itself`, `gui-has-no-node-modules`).
- Secrets never enter this half: provider credentials live in the server half (FR-010).
- Type-checked by `tsconfig.gui.json` against the vendor contract (1.21) surface mirrored
  in `contract.d.ts`; emitted by `scripts/build-gui.ts` (`bun run build`).
