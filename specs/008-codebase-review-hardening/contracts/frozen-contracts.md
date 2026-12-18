# Frozen Contracts: Codebase Review and Hardening

**Branch**: `008-codebase-review-hardening` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

This feature changes no external interface (spec Assumptions, FR-003, FR-010). The inventory below is the authoritative list of contracts a review fix must not alter; when review finds code contradicting any of them, the code is fixed to match the contract — the contract is not rewritten (spec Edge Cases).

## 1. Package surface

- Exports: `.` → `src/server/index.ts`; `./rpc` → `src/rpc.ts`; `./gui-experimental` → `dist/gui/plugin.toml`.
- Published `files` whitelist: `src/server`, `src/core`, `src/providers`, `src/rpc.ts`, `src/gui/manifest`, `dist`, `LICENSE`.
- Guard: `bun run pack:check` (`scripts/check-package.ts`) — rejects the legacy `dist/gui-experimental.cjs` bundle, `tests/`, `specs/`, `scripts/`, `.specify/`, fixtures, and unexpected adapters from the tarball.
- Authoritative source: `package.json`.

## 2. RPC contract (`StatusRpc`)

- Typed shared contract in `src/rpc.ts`; server registers `listProviders` and `fetchStatus`; the GUI discovers the catalog and decodes responses with canonical decoders (`src/gui/status-client.ts`).
- Server envelopes an RPC result as `{ "output": ... }`; the window half unwraps it before decoding (`src/gui/init.ts:46-49`).
- Dependency rule: `rpc.ts` imports no implementations (`.dependency-cruiser.cjs`).

## 3. Provider failure codes and exact messages

Documented in README (per-provider failure tables) and enforced by `tests/contract/*`:

- `deepseek.*`: `credential_missing`, `credential_rejected`, `insufficient_balance`, `rate_limited`, `unavailable`, `unexpected_response`, plus `invalid_json` (non-JSON HTTP 200 body → `DeepSeek returned a response that was not valid JSON.`) and `unexpected_status` (HTTP status outside {200, 401, 402, 403, 429, 500–599} but within 100–599 → `DeepSeek returned unexpected HTTP status N.`) — added by 010.
- `zai-coding-plan.*`: `credential_missing`, `credential_rejected`, `no_plan`, `rate_limited`, `unavailable`, `unexpected_response`, plus `provider_error_code` (validated non-success envelope code inside HTTP 200 → `Z.AI reported error code N for the usage request.`), `invalid_json` (→ `Z.AI returned a response that was not valid JSON.`), and `unexpected_status` (→ `Z.AI returned unexpected HTTP status N.`) — added by 010.
- `moonshotai[-cn].*`: `credential_missing`, `credential_rejected`, `rate_limited`, `unavailable`, `unexpected_response` (no 402 kind; low balance is in-band data), plus `provider_error_code` (validated non-zero envelope code → `<displayName> reported error code N for the balance request.`), `invalid_json` (→ `<displayName> returned a response that was not valid JSON.`), and `unexpected_status` (→ `<displayName> returned unexpected HTTP status N.`) — added by 010.
- Interpolation rule (010): only validated integers are ever interpolated — HTTP statuses must be integers in 100–599 (RFC 9110 §15) and envelope codes integers in 0–999999; a missing, non-numeric, or out-of-range value falls back to the provider's frozen `unexpected_response` text. Success codes (`Z.AI` `200`, Moonshot `0`) are never rendered as error codes.
- Message strings are fixed safe English; unknown thrown values map to the generic `Subscription data could not be retrieved.`; keys, headers, raw bodies, and stack traces never surface.

## 4. Pill and dialog behavior matrix

- Pill states: Hidden / Retrieving (`Retrieving data...`, `status`) / Loaded (adapter `pillText`, `status`) / Failed (`Failed to get data!`, `circle-x`, danger) / Stale (last successful `pillText`, `circle-exclamation`, warning).
- Activation: retrieving does nothing; loaded opens details; failed opens error; stale opens details + error + last-successful-update note; labels stay on one line; click and Enter/Space both work.
- Dialog: loaded/failed/stale titles and body composition per README; in-place updates on refresh; close paths (`Close`, Escape, outside click, target change); `Refresh` control freezes content while running; focus rules (Close first, restore to pill or prompt input).
- Authoritative source: README "Features" + specs/001 and 007.

## 5. Refresh scheduling and configuration

- Immediate retrieval on activation, then every `refreshIntervalSeconds` (default 180 s; accepted whole seconds 30–3600; malformed/out-of-range silently normalize to 180 s; no error anywhere).
- Single-flight; dialog `Refresh` starts an extra immediate retrieval; the next scheduled refresh is measured from its completion; interval change applies from the next app start.
- Hard 10 s retrieval timeout bounds every provider request; timeout, network failure, and HTTP 5xx map to `unavailable`; cancellation is never a visible failure; no retries or cache.
- Authoritative source: README "Refresh scheduling" + "Configuration", spec 007.

## 6. Credentials resolution

- Active credential of the exact provider resolved per retrieval: `provider.get` → `integrationID` → `connection.active` → `connection.resolve` (only `type: "key"`, non-empty key); nothing cached or persisted.
- Provider IDs are exact: adapters activate only for `deepseek`, `zai-coding-plan`, `moonshotai`, `moonshotai-cn`; anything else stays hidden with zero requests.
- Key confinement: used only in the `Authorization` header (raw key for Z.AI, `Bearer` for DeepSeek/Moonshot); never reaches GUI, RPC output, errors, logs, or persisted state.

## 7. Window-half composition contract (Psychoscript 1.21)

- `dist/gui`: `plugin.toml` (contract 1.21) + emitted plain-CommonJS window half reusing core modules; built by `bun run build` (`scripts/build-gui.ts`).
- Host libraries come from `require` (`@opencode/plugin`, `@opencode/ui`) — the VM provides no `plugin`/`ui` globals (`src/gui/contract.d.ts`, observed 2026-12-17 on host 2.6.1).
- Injection points are fixed: `Clock`, `Scheduler`, `IntervalReader`, transport — injected at composition; the controller owns no timers directly.

## 8. Structural platform isolation (Moonshot)

- One adapter instantiated twice: `moonshotai` (global) and `moonshotai-cn` (China); each instance contacts only its own endpoint with its own credential — a global key never reaches the China service and vice versa. Duplication across the two instances is intentional isolation (research R5) and MUST NOT be merged.
