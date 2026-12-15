# Implementation Plan: Manual Refresh of Subscription Data

**Branch**: `006-manual-refresh` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-manual-refresh/spec.md`

## Summary

Add a user-triggered refresh path for the subscription pill: a `Refresh` control in the
details view footer (available in `loaded`, `failed`, and `stale`) starts an immediate
retrieval attempt through the existing `fetchStatus` pipeline. During the attempt the
display is frozen — the pill keeps its exact previous projection and the open details
view keeps its content, with the busy indication confined to the refresh control
(`Refresh` → disabled `Refreshing...`). On settle, the attempt applies the same state
transitions as a scheduled refresh: success → `loaded` (indications cleared, new
`lastSuccessAt`), failure → `failed` (no data ever) or `stale` (retained data + latest
error). The in-flight fact is a controller-owned boolean flag, not a new state kind, so
the dialog never closes mid-attempt and no consumer switch grows a branch. The pending
scheduled refresh is cancelled at refresh start and restarted from the attempt's
completion; target changes keep discarding late outcomes via the existing
dispose/generation mechanisms.

## Technical Context

**Language/Version**: TypeScript 5.9.3 (strict mode, `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`); Node.js >= 22.12; Bun 1.4.5 (package manager/scripts);
OpenCode Desktop 2.5.1 (`@opencode/plugin` 2.5.1) with SolidJS 1.9.21 and Effect 4.1.0
as peer dependencies. Unchanged from features 004/005.

**Primary Dependencies**: None new. The delta touches `src/core/subscription-controller.ts`,
`src/gui/setup.ts` (+`DialogLifecycle`), `src/gui/dialog.tsx`, and `src/gui/i18n/en.ts`.
Standard-library timers and the existing host `Ui.Button`/`Ui.Dialog` components only.
Dev tooling unchanged: Vitest 5.1.2, jsdom 31.3.0, @solidjs/testing-library 0.8.10,
Biome 2.6.11, dependency-cruiser 18.9.1, Vite 7.3.8.

**Storage**: None. No persistence, no store schema changes, no new settings; the
in-flight flag and refresh action are runtime-only.

**Testing**: Vitest unit tests — an extended `subscription-controller.test.ts` (refresh
transitions, single-attempt guard, schedule cancel/restart, in-flight flag edges,
dispose/`unsupported` during manual refresh); `dialog-lifecycle.test.ts` (controls
forwarding, stays-open rule); `tests/ui/dialog.test.tsx` (button rendering, disabled +
label switch, focus retention); `setup.test.ts` / `setup-integration.test.ts` (runtime
wiring, generation guard, pill untouched); existing suites must pass as-is — no fixture
updates expected anywhere (all contract changes are additive).

**Target Platform**: OpenCode Desktop 2.5.1 on macOS, Linux, and Windows; GUI plugin
bundle (`dist/gui-experimental.cjs`). No server, RPC, provider, or core-state-model
changes.

**Project Type**: Single npm package; OpenCode Desktop plugin. Client-side
scheduling/UX delta across the core controller and the GUI composition layer.

**Performance Goals**: Unchanged (existing refresh schedule, existing 10-second adapter
guard where applicable). Manual refresh adds no polling, no extra requests beyond one
per attempt window, and constant-time UI updates on the existing state signal.

**Constraints**: Content freeze during the attempt is absolute (FR-005, FR-013,
FR-014): no `retrieving` emission, no placeholder body, no pill change — this forbids
the naive "set state to retrieving" approach (research R1). At most one attempt per
target at any moment (FR-004/SC-003); refresh during in-flight is silently ignored, not
queued. Next scheduled refresh measured from the manual attempt's completion (FR-009).
English-only fixed copy per the existing i18n convention (R7).

**Scale/Scope**: One modified core unit (controller: `refresh()`, `inFlight` getter,
`onInFlightChange` option), one modified runtime/lifecycle unit (`setup.ts`: runtime
forwarding + dialog controls), one modified presentational component (`dialog.tsx`:
footer button), two copy keys, four to five updated test suites. No new modules, no new
public exports beyond the additive members of existing ones.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Result | Evidence |
|------|--------|----------|
| I. SOLID Design | PASS | The controller keeps its single responsibility (own status, schedule, attempts) and gains the refresh action + in-flight fact on its existing public contract; the dialog stays presentational and receives `inFlight`/`onRefresh` as injected props; outcome rules remain in the pure transition functions (`applyFetchSuccess`/`applyFetchFailure`) — no unit mixes concerns and no postcondition weakens. |
| II. Modular Architecture | PASS | Dependencies stay inward: GUI → core (`SubscriptionController` public API), no core/GUI import reversal, no provider or server imports added. The flag crosses modules as a typed callback in existing options objects; no global mutable state, no import-time side effects. |
| III. Extensibility and Reuse | PASS | The refresh action extends the existing controller contract instead of introducing a parallel path; no branching on concrete types anywhere (`refresh()` is origin-agnostic and scheduled refresh shares the same `#fetch`). No speculative abstraction: the flag is a single boolean, not a generic "attempt registry". |
| IV. Self-Documenting Code | PASS | Domain names (`refresh`, `inFlight`, `onInFlightChange`, `DialogRefreshControls`), TSDoc on the new public members (contracts §1–§3), normative invariants I-1–I-10 in [contracts/manual-refresh.md](./contracts/manual-refresh.md); README updates happen in the same change. No `any` crosses a boundary. |
| V. Simplicity and Readability | PASS | The flag is the minimal mechanism that satisfies the content-freeze requirements (rejected alternatives: new state kind, `retrieving` emission — research R1, with reasons). Nesting ≤ 3, early returns (`refresh()` guard), no new layers, minimal export growth (one getter, one method, two option fields, two props, two copy keys). |
| Architecture Standards | PASS | Each touched unit keeps its public-contract tests (controller, dialog lifecycle, dialog UI, setup wiring); dependency-cruiser, typecheck, Biome run via `bun run verify`; no new runtime dependencies; configuration/wiring stays at the composition root (`setup.ts`). |
| Development Workflow & Quality Gates | PASS | Spec + plan exist (this document); behavior is fully automatable with deterministic doubles (`ManualScheduler`/`ManualClock`, controllable clients); implementation gated on `bun run verify` and `bun run pack:check`; optional live check documented in [quickstart.md](./quickstart.md). |
| Governance | PASS | No amendment or complexity exception required; no existing principle or prior feature contract is superseded — all deltas are additive (contracts §5). |

**Post-design re-evaluation (Phase 1)**: PASS. The data model, contract, and quickstart
are consistent with spec FR-001–FR-014 and SC-001–SC-005, including both clarified
clarifications (dialog frozen during the attempt; pill frozen when the view is closed).
No violation or complexity exception was introduced by the design.

## Project Structure

### Documentation (this feature)

```text
specs/006-manual-refresh/
├── plan.md                       # This file (/speckit.plan output)
├── research.md                   # Phase 0 decisions R1–R8
├── data-model.md                 # In-flight flag, refresh request, outcome matrix
├── quickstart.md                 # Automated validation + optional live check
├── contracts/
│   └── manual-refresh.md         # Public-contract delta: controller, runtime, dialog, copy
├── checklists/
│   └── requirements.md           # Specification quality checklist (16/16)
└── tasks.md                      # Phase 2 output (/speckit.tasks; not created here)
```

### Source Code (repository root)

```text
package.json / bun.lock / tsconfig.json / vite.config.ts / vitest.config.ts / biome.json
.specify / specs/                  # Unchanged tooling
README.md / README.ru.md           # Update GUI feature description (manual refresh)
src/
├── core/
│   ├── index.ts                   # Unchanged (existing re-exports already cover the controller API)
│   ├── subscription-controller.ts # MODIFIED: refresh(), inFlight getter, onInFlightChange option
│   ├── subscription-state.ts      # Unchanged (transition functions reused verbatim)
│   └── …                          # Unchanged (errors, settings, provider-status, registry, adapter)
├── gui/
│   ├── setup.ts                   # MODIFIED: in-flight signal + runtime wiring; DialogLifecycle.render controls
│   ├── dialog.tsx                 # MODIFIED: footer Refresh control (busy/disabled + label)
│   ├── i18n/en.ts                 # MODIFIED: dialog.refresh, dialog.refreshing
│   ├── pill.ts                    # Unchanged (FR-014: projection frozen by construction)
│   ├── status-client.ts           # Unchanged (same fetchStatus path)
│   └── …                          # Unchanged (definition, settings, gui entry)
├── rpc.ts                         # Unchanged
├── server/                        # Unchanged
└── providers/                     # Unchanged (all adapters)
tests/
├── ui/
│   └── dialog.test.tsx            # MODIFIED: Refresh control rendering/behavior
└── unit/
    ├── core/
    │   └── subscription-controller.test.ts  # MODIFIED: refresh battery + flag edges
    └── gui/
        ├── dialog-lifecycle.test.ts         # MODIFIED: render controls, stays-open rule
        ├── setup.test.ts                    # MODIFIED: runtime forwarding, generation guard
        ├── setup-integration.test.ts        # MODIFIED: composition wiring, pill-frozen pin
        ├── pill.test.ts                     # Unchanged (must pass as-is)
        └── interval-change.test.ts          # Unchanged (reschedule semantics intact)
```

**Structure Decision**: Single-package plugin; the delta spans exactly the three units
that already own the relevant responsibilities — the core controller (attempts and
scheduling), the GUI composition (runtime + dialog lifecycle wiring), and the
presentational dialog (footer control). The in-flight fact crosses from core to GUI as
a typed callback already carried by the existing options objects, so no new module,
port, or registry is introduced, and the pill layer is untouched by construction.

## Design Outline

### Controller (`src/core/subscription-controller.ts`)

- `refresh(): void` — guard `#started && !#disposed && !#inFlight`; cancel the pending
  scheduled refresh; run the existing `#fetch()`. No state emission at start (I-2).
- `get inFlight(): boolean` — exposes the existing `#inFlight` fact.
- `#setInFlight(value)` — updates the field and notifies `onInFlightChange`; called at
  attempt start and in `#fetch`'s `finally` for every origin (I-5).
- `#fetch` outcome handling and the `finally` reschedule remain byte-identical, which
  delivers FR-009 and the `unsupported` rule unchanged (I-3, I-4, R6).

### Runtime and dialog lifecycle (`src/gui/setup.ts`)

- `SubscriptionRuntime.refresh()` — forwards to the active controller; no-op without
  one (I-7).
- `SubscriptionRuntimeOptions.onInFlightChange` — forwarded generation-guarded; the
  runtime re-emits `false` when the controller is replaced or disposed (I-6).
- `DialogLifecycle` render signature gains a `DialogRefreshControls` argument
  (`{ inFlight, refresh }`); `sync` keeps closing only on non-openable states —
  unreachable during an attempt, which is what keeps the view open (I-8).

### Details dialog (`src/gui/dialog.tsx`)

- New props `inFlight?: () => boolean`, `onRefresh?: () => void`; when `onRefresh` is
  present the footer renders `Refresh` before `Close` — disabled with the label
  `Refreshing...` while `inFlight`, enabled `Refresh` otherwise; `Close` keeps
  autofocus (I-9, I-10). Body/title rendering is untouched; the frozen state is what
  freezes the content (I-8).

### Unchanged behavior (explicit)

- Pill projections for all five states (FR-014); `hidden` yields no pill and no control
  (FR-010). State transition functions, failure mapping, fallback copy, stale note,
  interval settings and reschedule semantics, status client, RPC, server, providers.

### Test coverage

- Controller battery (new cases): success/failure from `failed`/`stale`/`loaded` per
  the outcome matrix; `refresh` during in-flight (no second request, no state emission);
  timer cancelled at refresh start and restarted from completion; flag true→false
  exactly once per attempt; dispose mid-refresh discards the outcome; `unsupported`
  hides and stops scheduling; interval change during in-flight still defers to
  completion.
- Dialog/lifecycle: render receives controls; body and open-ness frozen while
  `inFlight`; button disabled + label switch; click invokes `refresh`; Close keeps
  focus; close cleanup unchanged.
- Setup/runtime: GUI flag tracks the active controller and resets on target change;
  `runtime.refresh()` no-op without a target; integration pins the pill-frozen rule and
  the full wiring through the fixture composition.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitution violations or complexity exceptions are required. The in-flight flag is
the minimal mechanism for the content-freeze requirements (FR-005/FR-013/FR-014) that a
state-based approach cannot deliver without violating FR-013 (research R1); its size
(one boolean, one callback) and scope (controller → runtime → dialog) are recorded in
research rather than tracked as a violation.

## Open Risks

| Risk | Handling |
|------|----------|
| Emitting `retrieving` (or a new state) during manual refresh would close the dialog and blank the display. | Forbidden by design: the attempt never changes the state (R1); the controller battery asserts no state emission at refresh start; the stays-open dialog tests pin FR-013. |
| A timer firing mid-attempt could cause a duplicate fetch or a double reschedule. | `refresh()` cancels the pending timer and the `#inFlight` guard absorbs any race; the single-timer invariant is asserted (only one active `ScheduledTask` at any moment — contracts I-1, I-3). |
| The GUI flag could describe a replaced target's attempt after a session/model switch. | Existing generation guard drops stale callbacks and the runtime re-emits `false` on replacement (I-6); setup tests pin the reset. |
| An `unsupported` result mid-manual-refresh could look like a regression against FR-013. | The close happens at settle (support loss), not during the attempt (R6); covered by a dedicated controller case and the lifecycle rule that only non-openable states close the view. |
| Someone later "generalizes" the flag into a new state kind or per-origin flags. | Contracts §5 pin the non-changes (pill untouched, no state kind added); FR-011 keeps both origins on one path, so per-origin flags have no consumer. |
| Existing tests could break if the dialog render signature changed shape incompatibly. | The change is additive (extra argument); all existing dialog/lifecycle fixtures pass as-is per quickstart outcome 4 — any failure there signals an unintended contract break. |

## Generated Artifacts

- [research.md](./research.md) — Phase 0 decisions R1–R8.
- [data-model.md](./data-model.md) — in-flight flag, refresh request, outcome matrix, UI projections.
- [contracts/manual-refresh.md](./contracts/manual-refresh.md) — public-contract delta with invariants I-1–I-10 and test mapping.
- [quickstart.md](./quickstart.md) — automated validation and optional live check.
