# Contract: Status RPC

**Version**: 1
**Feature**: [spec.md](../spec.md)
**Plan**: [plan.md](../plan.md)
**Data model**: [data-model.md](../data-model.md)

## Purpose

The server part owns provider adapters. The GUI part must not import provider
implementations or call provider APIs. This RPC is the only data path between them.

## Definition

```ts
import { Rpc } from "@opencode/plugin/rpc"

export const StatusRpc = Rpc.define({
  id: "opencode-limits-pill",
  methods: {
    listProviders: {
      input: { type: "object", additionalProperties: false },
      output: {
        type: "object",
        properties: {
          providerIDs: { type: "array", items: { type: "string" } },
        },
        required: ["providerIDs"],
        additionalProperties: false,
      },
    },
    fetchStatus: {
      input: {
        type: "object",
        properties: { providerID: { type: "string", minLength: 1 } },
        required: ["providerID"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["loaded", "failed", "unsupported"] },
          pillText: { type: "string", minLength: 1 },
          detailText: { type: "string", minLength: 1 },
          error: {
            type: "object",
            properties: {
              message: { type: "string", minLength: 1 },
              code: { type: "string" },
            },
            required: ["message"],
            additionalProperties: false,
          },
        },
        required: ["status"],
        additionalProperties: false,
      },
    },
  },
  events: {},
})
```

The JSON Schema output is `unknown` in TypeScript. The GUI client MUST decode it into the
typed union below and treat malformed output as a generic failure.

## TypeScript DTOs

```ts
interface ListProvidersOutput {
  readonly providerIDs: readonly string[]
}

// Wire alias only; the canonical union is ProviderStatusResult in src/core/provider-status.ts.
type FetchStatusOutput = ProviderStatusResult
```

`ErrorDetail` is the canonical type from `src/core/errors.ts`. `src/rpc.ts` imports or
re-exports both canonical types and MUST NOT redeclare `ProviderStatusResult` or
`ErrorDetail`.

## Semantics

- `listProviders` returns the provider IDs with a registered adapter. The GUI caches the
  set for the current server connection. Unknown providers are not in the set and their
  pill is hidden.
- `fetchStatus` returns `loaded` only for non-empty, single-line `pillText` and non-empty
  `detailText`. The single-line rule is enforced by the server and GUI core validators,
  not by a JSON Schema `pattern`: the OpenCode 2.5.1 host RPC validator disables patterns
  by default and rejects the output with `rpc.invalid_output`.
- `fetchStatus` returns `failed` for adapter failures and invalid/empty text. The error
  message is safe to show to the user. If a malformed response carries a missing, empty,
  or whitespace-only message, the GUI dialog shows the fixed fallback
  `Subscription data could not be retrieved.`
- `fetchStatus` returns `unsupported` when no adapter is registered. The GUI hides the
  pill; this is not shown as an error.
- RPC transport failures reject the client call. The GUI maps them to a generic failure
  state for a supported target and leaves the provider hidden if the catalog itself could
  not load.
- The server MUST honor the RPC `context.signal` and pass it to the adapter.
- The server MUST NOT return stack traces, credentials, tokens, or raw provider
  responses.

## Versioning

The RPC ID is stable for the package lifetime. The package version is the protocol
version. A breaking change to a method name, input shape, or output meaning requires a
major package version and a compatibility note in the release. Additive optional fields
may ship in a minor version.

## Security and privacy

- No provider credentials or subscription text are logged by the server or GUI.
- The RPC is exposed only through the OpenCode plugin host; no separate HTTP surface is
  added.
- The GUI renders returned text as plain text, never as HTML or Markdown.

## Test obligations

1. `listProviders` returns exactly the registered provider IDs.
2. Unknown provider IDs produce `unsupported`, not an RPC error.
3. Adapter failures produce a `failed` result with a non-empty message.
4. Empty/whitespace text produces `failed`.
5. Aborted requests reject and are not converted to `failed`.
6. The client decoder rejects malformed responses.
7. The server never logs adapter text or error details.
8. `src/rpc.ts` imports or re-exports the canonical `ProviderStatusResult` and
   `ErrorDetail`; it does not declare parallel DTOs.
9. A malformed or message-less `failed` payload is rendered with the fixed fallback
   `Subscription data could not be retrieved.`
