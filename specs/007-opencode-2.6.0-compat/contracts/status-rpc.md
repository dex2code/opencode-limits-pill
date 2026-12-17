# Contract: StatusRpc (window ↔ server), unchanged on 2.6.0

Feature: `/specs/007-opencode-2.6.0-compat/spec.md` · Date: 2026-12-17

The RPC contract is unchanged from 2.5.1 (`src/rpc.ts`, consumed by both halves). This
document records where it lives on 2.6.0 and the one new consumer-side transport.

## Definition (server half, unchanged)

- Id: `opencode-limits-pill` (`Rpc.define({ id, methods, events: {} })`, `src/rpc.ts`).
- `listProviders` — input `{}` → output `{ providerIDs: string[] }` (exact provider ids of
  the built-in adapters).
- `fetchStatus` — input `{ providerID: string }` → output
  `{ status: "loaded" | "failed" | "unsupported", pillText?, detailText?, detailTitle?,
     error?: { message: string, code?: string } }`.
- Registration: `ctx.rpc.register(StatusRpc, handlers)` in `src/server/plugin.ts`; handlers
  resolve credentials per call via `ctx.provider`/`ctx.integration` and never log or return
  secret material (FR-010).

## Transport on 2.6.0 (window half, new)

- `ctx.GetService("Server").RpcAsync("opencode-limits-pill", "listProviders" | "fetchStatus",
  input, options?)` — the host performs `POST /api/rpc/<rpcId>/<method>` against the
  window's active server (`ServerService` contract, since 1.15).
- **Envelope**: the endpoint answers `{"output": <result>}` (`packages/server` rpc handler),
  and `ServerResponse.json` is the raw body — the gateway must unwrap `.output` before
  decoding. Decoding the body directly always fails: the catalog bootstrap's `void`-ed
  promise rejects silently, the catalog stays empty, and the pill stays hidden while the
  plugin row shows "On". Observed 2026-12-17, host 2.6.1.
- Calls run from async handlers/tasks, never from a render (`show`/`render` are
  synchronous); results land in the `StatusSnapshot` and are surfaced via
  `Contribution.Refresh()` / `ScriptSignal` versions (research R5).
- Errors: transport failures map to the existing generic failure path (safe English
  strings, no raw bodies/status codes surfaced) — unchanged from 2.5.1 client behavior.

## Consistency rules

- The window half cannot import `src/rpc.ts` (Psychoscript sandbox: plain JS, host modules
  only). Its literals live in `src/gui/ids.ts` and MUST be covered by a drift-guard unit
  test asserting equality with the `StatusRpc` definition's id and method names.
- Payload changes require updating both halves and the decoders in `src/core` together;
  decoders stay canonical (unknown shapes fail safely as `unexpected_response` — behavior
  frozen by FR-008).

## Non-goals

No events (`events: {}` as before); no new methods; no version negotiation beyond the
manifest `contract` field.
