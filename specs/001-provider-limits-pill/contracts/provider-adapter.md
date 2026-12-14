# Contract: Provider Adapter

**Version**: 1
**Feature**: [spec.md](../spec.md)
**Plan**: [plan.md](../plan.md)
**Data model**: [data-model.md](../data-model.md)

## Purpose

A provider adapter is the only place that knows a provider's subscription shape. It
normalizes the provider's data into display-ready text and reports failures as
human-readable error details. The core, server RPC, pill, and dialog never parse
provider-specific fields.

## TypeScript contract

```ts
interface ProviderAdapter {
  readonly providerID: string
  fetchStatus(input: FetchStatusInput): Promise<ProviderStatusPayload>
}

interface FetchStatusInput {
  readonly signal: AbortSignal
}

interface ProviderStatusPayload {
  readonly pillText: string
  readonly detailText: string
}
```

## Rules

### Identity

- `providerID` MUST be the provider identifier reported by the active model. It is
  case-sensitive and compared by exact string equality.
- The registry MUST accept at most one adapter per `providerID`.
- A duplicate registration MUST be rejected and MUST leave the first adapter active.

### Output

- `pillText` MUST be non-empty, single-line, plain text. The pill truncates long text.
- `detailText` MUST be non-empty, plain text. The dialog preserves line breaks but does
  not render Markdown or HTML.
- Text SHOULD be concise enough for a status pill; the adapter owns abbreviation and
  formatting decisions.
- The adapter MUST NOT return a partially normalized object, a raw provider response, or
  an error object as text.

### Failure

- The adapter SHOULD throw `ProviderAdapterError` with a user-facing `message` and an
  optional stable `code` for expected provider failures.
- An unknown thrown value MUST be mapped by the status service to a generic failure
  message. Stack traces, credentials, tokens, and raw response bodies MUST NOT cross the
  RPC boundary.
- Empty or whitespace-only `pillText` or `detailText` MUST be treated as a failed
  retrieval by the status service, not as a loaded status.
- An aborted request MUST reject with an abort error and MUST NOT become a user-visible
  failure.

### Cancellation and lifetime

- The adapter MUST pass `signal` to every cancellable operation.
- The status service MUST abort the adapter when the RPC caller disconnects or the plugin
  unloads.
- Adapters MUST NOT start background timers. Refresh scheduling belongs to the GUI
  controller; one call corresponds to one retrieval.

### Packaging

- Adapters are built-in modules of the main plugin package. Runtime discovery and
  external adapter packages are out of scope.
- Production adapters are registered in `src/providers/index.ts`. A new provider adds a
  module under `src/providers/<provider-id>/` and one registration entry; no GUI or RPC
  changes are required.
- This stage ships no production adapter. The test adapter lives under `tests/fixtures/`
  and is never included in the published package.

## Required adapter test suite

Every adapter MUST pass the same contract suite:

1. Returns non-empty pill and detail text for a successful response.
2. Returns single-line `pillText` with no newline characters.
3. Reports a user-facing error message for an expected failure.
4. Honors `AbortSignal` and rejects when aborted.
5. Does not leak raw response bodies or secrets in the error message.
6. Is deterministic under the same test double/sandbox.

The test-only adapter in `tests/fixtures/test-adapter.ts` is the reference implementation
of this suite. Future production adapters reuse the suite with provider-specific
fixtures.

## Compatibility

Adding a required field or changing the meaning of an existing field is a breaking
contract change and requires a major package version plus a migration note. Additive,
optional fields may ship in a minor version.
