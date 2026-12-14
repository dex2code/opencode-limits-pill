# Providers

Provider adapters are the only place that knows a provider's subscription shape. The
production catalog is intentionally empty in this stage.

## Add a provider

1. Create `src/providers/<provider-id>/index.ts` and export a `ProviderAdapter` from
   `src/core`. Its `providerID` must exactly match the active model's provider ID.
2. Return non-empty, display-ready `pillText` (one line) and `detailText` (line breaks are
   preserved). Throw `ProviderAdapterError` for expected failures; include a safe
   user-facing message and an optional stable code.
3. Register the adapter in `src/providers/index.ts`. No GUI, RPC, server, or core changes
   are required.
4. Reuse `tests/contract/adapter-suite.ts` with provider-specific fixtures.

Adapters run on the server, may receive credentials and network access there, and must
honor the supplied `AbortSignal`. They must not start timers or call the GUI.
