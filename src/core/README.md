# Core

Framework-free contracts and rules shared by the server and GUI:

- `provider-adapter.ts` — the `ProviderAdapter` extension point and payload validation.
- `provider-registry.ts` — duplicate-safe provider registration and catalog snapshots.
- `provider-status.ts` — canonical `ProviderStatusResult`, its runtime decoder, and the
  GUI's `ProviderStatusClient` port.
- `settings.ts` — the 180-second default and whole-second 30–3600 validation.
- `subscription-state.ts` — the hidden/retrieving/loaded/failed/stale state machine.
- `subscription-controller.ts` — single-target scheduling, single-flight requests, abort
  handling, and stale/retry transitions.

The core never creates timers: `Clock`, `Scheduler`, and `IntervalReader` are injected by
`src/gui/setup.ts`. It does not import Solid, Electron, the OpenCode SDK, or network code.
