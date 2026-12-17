# Core

Framework-free contracts, validation, state machine, controller, and error mapping shared
by the server, providers, and GUI. The core never creates timers, performs I/O, imports
Solid/Electron/OpenCode SDK/Effect, or reads configuration directly; all environment
effects arrive through narrow injected ports.

## Modules

### `errors.ts`

- `ErrorDetail` — safe user-facing `{ message, code? }`.
- `GENERIC_FAILURE_MESSAGE = "Subscription data could not be retrieved."` — fixed fallback
  whenever no safe non-empty message exists.
- `ProviderAdapterError(message, { code?, cause? })` — expected provider failure carrying a
  safe message and optional stable code. Adapters should throw this instead of raw
  provider/transport errors.
- `toErrorDetail(error)` — returns a trimmed `ProviderAdapterError` message (with its code
  when non-empty); every other value becomes the generic fallback so stack traces,
  credentials, and raw responses never reach the UI.
- `isAbortError(error)` — detects an error named `AbortError`.
- `createAbortError()` — builds an error shaped like a cancellation, matching
  `isAbortError`; the shared abort error for the credential chain and retrieval guard.

### `decode.ts`

Shared helpers for decoding untrusted provider payloads:

- `UnknownRecord` — a plain (non-array) object of unknown shape.
- `isPlainRecord(value)` — the top-level shape guard accepted for every provider response.

### `retrieval-guard.ts`

`withRetrievalGuard(callerSignal, retrieve, { timeoutMs, mapUnavailableFailure })` bounds one
provider retrieval — credential resolution included — by a hard timeout even if the injected
transport ignores abort:

- Caller cancellation rejects with an abort error and stays invisible to the state machine.
- A timeout, or an abort-shaped rejection from a transport that ignores abort, rejects with
  the safe unavailable failure built by `mapUnavailableFailure`.
- When the guard wins the race, the losing retrieval rejection is swallowed so it never
  becomes an unhandled rejection.

All three built-in adapters bound their retrievals through this one helper; the per-provider
timeout constants and unavailable-failure factories stay in each provider module.

### `provider-adapter.ts`

The extension point implemented by every provider adapter:

```ts
interface ProviderAdapter {
  readonly providerID: string
  fetchStatus(input: { readonly signal: AbortSignal }): Promise<ProviderStatusPayload>
}

interface ProviderStatusPayload {
  readonly pillText: string
  readonly detailText: string
  readonly detailTitle?: string
}
```

- `providerID` must be a non-empty string matching the active model's provider ID exactly.
- `pillText` is one line; `detailText` may contain line breaks; optional `detailTitle` is
  an adapter-supplied one-line dialog title. The core never reinterprets provider values.
- `validateProviderStatusPayload(value)` rejects non-strings, empty/whitespace-only text,
  and `pillText` or `detailTitle` containing `\r` or `\n`; an absent `detailTitle` stays
  absent. Valid text is returned without rewriting.
- `assertProviderAdapter(value)` checks the structural contract at registration time.

### `provider-registry.ts`

- `ProviderRegistry` maps provider ID to adapter.
- `register(adapter)` validates the adapter and throws `DuplicateProviderAdapterError` when
  the provider ID is already registered; the existing registration remains authoritative.
- `get(providerID)` returns an adapter or `undefined` without creating one.
- `listProviderIDs()` returns registered IDs in registration order.
- `catalog()` returns a `ProviderCatalog` (`ReadonlySet<string>`) snapshot for the GUI.
- `size` returns the number of registered adapters.

### `provider-status.ts`

Canonical result types and decoders shared across the RPC boundary:

```ts
type ProviderStatusResult =
  | { status: "loaded"; pillText: string; detailText: string; detailTitle?: string }
  | { status: "failed"; error: ErrorDetail }
  | { status: "unsupported" }
```

- `ProviderStatusClient` — GUI port with `listProviders({ signal? })` and
  `fetchStatus({ providerID }, { signal? })`.
- `decodeListProvidersOutput(value)` — validates `{ providerIDs: string[] }` and copies the
  list.
- `decodeProviderStatusResult(value)` — validates loaded payloads with the payload
  validator, failed results with a string message and optional string code (an empty
  message is allowed and falls back in the dialog), and the unsupported variant.
- `genericFailureResult()` — `{ status: "failed", error: { message: GENERIC_FAILURE_MESSAGE } }`.

### `settings.ts`

- `DEFAULT_REFRESH_INTERVAL_SECONDS = 180`,
  `MIN_REFRESH_INTERVAL_SECONDS = 30`, `MAX_REFRESH_INTERVAL_SECONDS = 3600`.
- `isValidRefreshInterval(value)` — integer in the inclusive 30–3600 range.
- `parseRefreshInterval(input)` — trims the draft, accepts only plain decimal digits
  (`^\d+$`), parses the whole number, and validates the range. Failures report
  `"empty"`, `"not-an-integer"`, or `"out-of-range"`.
- `normalizeRefreshIntervalSeconds(value)` / `normalizeRefreshSettings(value)` — replace
  missing or invalid stored values with 180 seconds.
- `RefreshSettings` — persisted shape `{ refreshIntervalSeconds }`.

### `subscription-state.ts`

The complete pill/dialog state machine:

```ts
type SubscriptionState =
  | { kind: "hidden" }
  | { kind: "retrieving" }
  | { kind: "loaded"; pillText; detailText; detailTitle?; lastSuccessAt }
  | { kind: "failed"; error }
  | { kind: "stale"; pillText; detailText; detailTitle?; error; lastSuccessAt }
```

- `isDialogOpenable(state)` — true only for `loaded`, `failed`, and `stale`.
- `applyFetchSuccess(state, payload, lastSuccessAt)` — hidden stays hidden; otherwise moves
  to `loaded` with the new text, optional adapter title, and timestamp.
- `applyFetchFailure(state, error)` — hidden stays hidden; `loaded`/`stale` moves to
  `stale`, preserving the last `pillText`, `detailText`, optional `detailTitle`, and
  `lastSuccessAt` while storing the new error; `retrieving`/`failed` becomes `failed` with
  the error (a first-retrieval or repeated failure never invents a snapshot).
- Helpers `hiddenState()` and `retrievingState()` return the initial states.

### `subscription-controller.ts`

`SubscriptionController` owns one target's status, refresh schedule, and stale/retry
transitions:

- Injected ports: `ProviderStatusClient`, `Clock`, `Scheduler`, `IntervalReader`, optional
  `onStateChange` and `onInFlightChange`. `ActiveTarget` is
  `{ sessionKey, providerID, modelID, variant? }`; `targetsEqual` compares all fields.
- `start()` performs an immediate retrieval (state `retrieving`) and schedules refreshes.
  It is idempotent and does nothing after disposal.
- `reschedule()` cancels the pending timer and schedules the next refresh using the latest
  interval when a request is not in flight; an in-flight request schedules after settling
  so overlapping requests cannot occur.
- `#fetch()` enforces single-flight, aborts via `AbortController`, and ignores results after
  disposal or abort. A `loaded` RPC result applies success; a `failed` result applies
  failure; an `unsupported` result hides the pill and stops scheduling; thrown errors map
  through `toErrorDetail` unless they are abort/disposal.
- After a settled request, while the controller is still started and not disposed, the
  next refresh is scheduled with the normalized interval (milliseconds = seconds × 1000).
  An `unsupported` result stops scheduling.
- `dispose()` aborts the in-flight request, cancels the timer, and permanently discards
  later results.

`src/gui/init.ts` provides the real `Clock` and `Scheduler` (`src/gui/scheduler.ts`) and the
options-backed interval (`configuredIntervalSeconds` in `src/gui/ports.ts`).
