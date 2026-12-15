# Quickstart: Manual Refresh of Subscription Data

Feature: `/specs/006-manual-refresh/spec.md` · Date: 2026-12-15

Validation guide for the manual refresh delta. Normative behavior lives in
[contracts/manual-refresh.md](./contracts/manual-refresh.md) (invariants I-1–I-10) and
[data-model.md](./data-model.md) (outcome matrix §4) — this guide references them
instead of duplicating.

## Prerequisites

- Bun 1.4.5, Node.js >= 22.12 (see `package.json`).
- No credentials required for the automated suite: the controller/dialog tests use
  deterministic doubles (`tests/helpers/fakes.ts` `ManualScheduler`/`ManualClock` and
  controllable status clients).

## Automated validation (required)

```sh
bun run verify          # typecheck + Biome + dependency-cruiser + full test suite + build
bun run pack:check      # package guard (unchanged allowlist must still pass)
```

Targeted runs while iterating:

```sh
bun vitest run tests/unit/core/subscription-controller.test.ts   # refresh battery, in-flight flag
bun vitest run tests/unit/gui/dialog-lifecycle.test.ts           # controls forwarding, stays-open rule
bun vitest run tests/ui/dialog.test.tsx                          # Refresh button rendering/behavior
bun vitest run tests/unit/gui/setup.test.ts                      # runtime wiring, generation guard
bun vitest run tests/unit/gui/setup-integration.test.ts          # end-to-end composition wiring
```

### Expected outcomes

1. `subscription-controller.test.ts` passes the new refresh cases per contracts §6:
   success/failure transitions from `failed`, `stale`, and `loaded` match the outcome
   matrix (data-model §4); `refresh()` during an in-flight attempt starts nothing
   (I-1); no state is emitted at refresh start (I-2); the pending timer is cancelled on
   refresh and rescheduled from completion (I-3); `onInFlightChange` fires
   `true`…`false` exactly once per attempt (I-5); disposal during a manual refresh
   discards the outcome; an `unsupported` result hides the pill and stops scheduling.
2. `dialog-lifecycle.test.ts` and `dialog.test.tsx` pass the controls cases: the render
   callback receives `inFlight`/`refresh`; the dialog stays open with an unchanged body
   while `inFlight` (I-8); the Refresh button renders in loaded/failed/stale (I-9), is
   disabled with the label `Refreshing...` while in flight and `Refresh` otherwise, and
   Close keeps focus (I-10).
3. `setup.test.ts` / `setup-integration.test.ts` pass the wiring cases: the GUI flag
   tracks the active controller, resets to `false` on target change (I-6), and
   `runtime.refresh()` without a target is a no-op (I-7). Existing pill expectations
   pass unchanged — the pill never changes during a manual attempt (FR-014).
4. All previously existing suites pass as-is; no fixture updates are expected anywhere,
   because no existing public contract changed shape (only additive members).

## Manual live check (optional)

With real provider credentials configured in OpenCode Desktop:

1. Select a supported provider's model so the pill loads normally. Note the shown value.
2. **Stale path**: block the provider's network (or revoke the token), wait for a
   scheduled refresh to fail — the pill shows the retained value with the warning
   indication. Open the details view: data + error + last-success note, footer shows
   `Refresh` and `Close`.
3. Click `Refresh`: the button becomes disabled with `Refreshing...`; the body and the
   pill do not change while the request runs; the dialog does not close.
4. Restore the network, click `Refresh` again: the pill switches to fresh data without
   any error indication, the body shows fresh details, and the note's time updates.
5. **Failure path** (no data ever): revoke credentials for a fresh session so the pill
   shows `Failed to get data!`; open the view, click `Refresh`, keep the provider
   unreachable — the view stays open with the error, the button returns to `Refresh`,
   and the pill keeps the failure display.
6. **Pill-frozen check**: start a refresh against a slow/blocked provider, close the
   dialog while the request runs — the pill keeps its exact previous appearance until
   the outcome arrives.
7. **Rapid clicks**: click `Refresh` several times quickly (or while a scheduled
   refresh is running) — exactly one request per attempt window; the button stays busy
   and no duplicate fetch appears in the network log.

Restore the environment afterwards. Expectations in every step trace to contracts
I-1–I-10 and the spec's acceptance scenarios (US1–US3).

## Observed results (2026-12-15, implementation run)

- `bun run verify`: **green** — typecheck, Biome (no errors, no warnings), dependency-cruiser,
  45 test files / 517 tests (baseline 483 → +34 new refresh tests), build (`dist/gui-experimental.cjs`).
- `bun run pack:check`: **green** — 56 files, allowlist intact, no fixture or unexpected
  production adapters.
- Targeted suites: `subscription-controller.test.ts` 26/26 (11 pre-existing + 15 new),
  `dialog.test.tsx` 11/11 (6 pre-existing + 5 new), `dialog-lifecycle.test.ts` 10/10,
  `setup.test.ts` 14/14, `setup-integration.test.ts` 11/11 (3 pre-existing + 8 new journey
  tests), all other suites pass unchanged (quickstart outcome 4: no fixture updates were
  needed — the contract changes are additive).
- Live check: **skipped** — no real provider credentials are configured in this environment.
  Run it manually per the section above when credentials are available.
