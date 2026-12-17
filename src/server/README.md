# Server

The server part owns OpenCode plugin setup, adapter composition, the built-in registry,
status validation/error projection, active credential resolution, and the typed status
RPC. It never imports the GUI, Solid, or provider implementations outside
`src/providers`.

## Production entry (`index.ts`)

Exports the default server plugin created with `createServerPlugin`:

- id: `opencode-limits-pill` (the GUI host assigns the same id to the GUI half);
- adapters: a factory receiving `(options, context)` that calls
  `createProductionAdapters({ deepseek: { credentials, fetch }, zaiCodingPlan: { credentials, fetch, clock }, moonshotAi: { platform, credentials, fetch }, moonshotAiCn: { platform, credentials, fetch } })`;
- each `credentials.resolveApiKey(signal)` calls
  `resolveOpenCodeApiKey(context, <PROVIDER>_PROVIDER_ID, signal)` for the respective
  provider so the active credential is resolved fresh on every retrieval;
- each `fetch` forwards to the runtime's `globalThis.fetch`; the Z.AI Coding Plan `clock`
  reads `Date.now()` once per retrieval for the relative reset countdowns.

The production catalog contains the DeepSeek, Z.AI Coding Plan, and both Moonshot
adapters, so `listProviders` returns
`{ providerIDs: ["deepseek", "zai-coding-plan", "moonshotai", "moonshotai-cn"] }`.

## Plugin setup (`plugin.ts`)

`createServerPlugin({ id, adapters })` defines the OpenCode server plugin:

- `adapters` is either a fixed `readonly ProviderAdapter[]` or a factory
  `(options: PluginOptions, context: Plugin.Context) => readonly ProviderAdapter[]`.
  Passing the setup context lets the production entry bind the OpenCode credential APIs to
  the provider's credential port at composition time.
- On setup it builds a `ProviderRegistry`, registers every adapter (duplicate provider IDs
  throw `DuplicateProviderAdapterError`), creates a `StatusService`, and registers the
  `StatusRpc` handlers with `ctx.rpc.register`.
- `listProviders` returns `{ providerIDs: registry.listProviderIDs() }`.
- `fetchStatus` requires a non-empty string `providerID` and forwards the call context's
  abort signal to `StatusService`.
- Setup returns a cleanup that disposes the RPC registration when the plugin unloads.

## Status service (`status-service.ts`)

`StatusService.fetchStatus(providerID, { signal })`:

- returns `{ status: "unsupported" }` for unknown provider IDs without calling anything;
- calls `adapter.fetchStatus({ signal })`;
- validates the result with `validateProviderStatusPayload`; invalid/empty payloads become
  `{ status: "failed", error: { message: GENERIC_FAILURE_MESSAGE } }`;
- returns `{ status: "loaded", pillText, detailText }` — plus the optional `detailTitle`
  when the payload provides one — for valid payloads;
- maps `ProviderAdapterError` to `ErrorDetail` via `toErrorDetail`, preserving the safe
  message and optional code;
- maps any other thrown value to the generic fallback `Subscription data could not be
  retrieved.`;
- rethrows cancellation (`signal.aborted` or an abort error) instead of turning it into a
  user-visible failure.

## Credential resolver (`credentials.ts`)

`OpenCodeCredentialContext` is the narrow slice `Pick<Plugin.Context, "provider" |
"integration">`. `resolveOpenCodeApiKey(context, providerID, signal)` resolves the active
API key for one OpenCode provider:

1. `provider.get({ providerID })` → `Provider.Info.integrationID`;
2. `integration.connection.active(integrationID)` → active connection;
3. `integration.connection.resolve(connection)` → current credential;
4. accept only a credential with `type === "key"` and a non-empty, non-whitespace string
   key.

Behavior:

- Resolves on every call; never caches, persists, copies into settings, or logs the key.
- Works for stored key connections and active environment-backed connections, because
  OpenCode resolves environment-backed connections through the same API; the plugin never
  reads `process.env` directly.
- Returns `undefined` for a missing provider record, missing `integrationID`, missing active
  connection, undefined credential, non-key credential, empty/whitespace key, or any
  non-abort lookup failure.
- Checks cancellation before and after each asynchronous lookup; a cancelled signal or an
  abort error rejects with an `AbortError`. The SDK lookup methods take no signal, so the
  adapter's 10-second whole-retrieval guard bounds them.

## RPC contract (`src/rpc.ts`)

`StatusRpc = Rpc.define({ id: "opencode-limits-pill", methods, events: {} })`:

- `listProviders`: input `{}` (`additionalProperties: false`); output
  `{ providerIDs: string[] }`.
- `fetchStatus`: input `{ providerID: string }` (non-empty, no extra properties); output
  `{ status: "loaded" | "failed" | "unsupported", pillText?, detailText?, detailTitle?, error?: { message, code? } }`.
  Display text and error messages, when present, are non-empty strings; the error object
  has no extra properties.
- The RPC schema intentionally avoids JSON Schema `pattern` validation (OpenCode 2.5.1
  disables pattern checks by default); single-line pill text is enforced by the core
  payload validator and the GUI decoder instead.
- Shared output types `ListProvidersOutput` and `FetchStatusOutput` (`ProviderStatusResult`)
  are exported alongside `ErrorDetail` and `ProviderStatusResult`.

## Lifecycle and boundaries

- Removing the plugin disposes the RPC registration; the GUI half disposes its dialog and
  runtime controller, so no pill, dialog, timer, or in-flight request remains.
- The server holds no mutable module-level state; setup creates a plugin-scoped registry
  and service, and no balance snapshot or credential is stored.
- `bun run depcruise` enforces that the server does not import GUI code and that providers
  do not import server code.
