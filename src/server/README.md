# Server

The server part owns the built-in adapter registry and the typed status RPC.

- `createServerPlugin({ id, adapters })` builds a registry, registers the `StatusRpc`
  handlers, and disposes the registration with the plugin.
- `StatusService` looks up the active provider's adapter, validates its text, maps expected
  failures to safe `ErrorDetail` values, and propagates cancellation.
- `src/server/index.ts` composes the production plugin with an empty adapter catalog.

The server never imports the GUI, Solid, or provider implementations from outside
`src/providers`.
