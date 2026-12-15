# Research: Manual Refresh of Subscription Data

Feature: `/specs/006-manual-refresh/spec.md` · Date: 2026-12-15

Phase 0 output for `/speckit.plan`. The feature reuses the existing retrieval pipeline
end to end (`ProviderStatusClient.fetchStatus` → `SubscriptionController.#fetch` →
`applyFetchSuccess`/`applyFetchFailure`), so research is local design decision-making:
no API, protocol, or dependency research is needed. The two spec-level clarifications
(details-view behavior during the attempt, pill unchanged when the view is closed) were
settled during `/speckit.clarify` and are recorded in the spec's Clarifications section.
All unknowns below are resolved with decisions; none remain as NEEDS CLARIFICATION.

## R1. Representing the in-flight manual attempt: a flag, not a state

**Decision**: The controller exposes the existing in-flight fact as an observable boolean
(`inFlight` getter + `onInFlightChange` callback). A manual attempt does **not** change
the `SubscriptionState`: from `failed`/`stale`/`loaded` the display state stays exactly
as it is until the attempt settles.

**Rationale**: FR-005/FR-013/FR-014 forbid any content change during the attempt, so
emitting a new state is off the table. The two alternatives for expressing "a request is
running" both fail:

- *Emit `retrieving` during a manual attempt*: `DialogLifecycle.sync` closes the dialog
  whenever the state stops being openable, so the details view would close and re-open —
  a direct FR-013 violation, and the pill would flip to "Retrieving data..." (FR-005/FR-014
  violation). Also loses the retained data until settle.
- *Add a new state kind* (e.g. `{ kind: "refreshing", previous }`): every exhaustive
  consumer (`projectPill`, dialog title/body, `isDialogOpenable`, transitions) grows a
  branch for a state that renders identically to the state it wraps. Violates the
  simplicity principle for zero behavioral gain.

A flag is the minimal mechanism: the state machine keeps its four visible kinds, the
dialog receives one extra boolean, and "an attempt is running" is exactly what the
button's busy indication must express (FR-004).

**Alternatives considered**: new state kind (rejected above); polling `controller.state`
from the dialog (no reactive source, racy); keeping a GUI-side timestamp heuristic
(duplicated truth, hidden coupling).

## R2. Where the refresh control lives: the details-view footer

**Decision**: A `Refresh` button in the details view footer, next to the existing
`Close` button, rendered in every openable state (`loaded`, `failed`, `stale`).

**Rationale**: Fixed by the spec (Assumptions + Clarifications): the details view is the
surface already opened by clicking the pill in every state where refresh is needed; the
pill keeps its current meaning (open the view), and no secondary pill interactions are
introduced. FR-003 (single explicit action) and FR-012 (uniform availability) follow
directly.

**Alternatives considered**: pill double-click / long-press to refresh (rejected in the
spec: hidden affordance, conflicts with the click-to-open contract); a settings-page
action (unreachable from the pill's failure state, violates FR-003); a host command
(no click affordance in the pill surface).

## R3. Busy-flag scope: any in-flight attempt, both origins

**Decision**: `inFlight` is true for **any** retrieval attempt — the initial retrieval,
a scheduled refresh, or a user-triggered one. The details view's Refresh button shows
the busy indication whenever `inFlight` is true, and `refresh()` is a no-op in that
window (the controller's existing `#inFlight` guard already refuses concurrent starts).

**Rationale**: FR-004 states the rule for attempts of both origins ("manual or
scheduled"). Sourcing the button from one controller-level fact keeps a single source of
truth: if the user opens the details view while a scheduled refresh is running, the
button is honestly busy, and the outcome of that running attempt flows into the display
normally (FR-011 — identical outcome rules). A manual-only flag would need an extra
"why is this disabled?" state and could imply a second concurrent request is fine.

**Alternatives considered**: manual-only flag plus disabled-while-scheduled heuristic
(two facts, same UI rule — rejected); enabling the button during scheduled attempts and
queueing the click (a queued second request is a FR-004 violation — rejected).

## R4. Schedule semantics: cancel-then-restart from completion

**Decision**: `refresh()` cancels any pending scheduled refresh before starting the
attempt. The existing `finally` in `#fetch` — which schedules the next refresh when the
attempt settles and the target is still active — is left unchanged, so the next
scheduled refresh is measured from the manual attempt's completion (FR-009).

**Rationale**: Without cancelling, a timer that fires mid-attempt is absorbed by the
`#inFlight` guard but consumes itself, which is wasted scheduling and harder to reason
about; cancelling makes "one pending timer or one in-flight attempt, never both" an
explicit invariant. The settle-time restart already satisfies FR-009 and the edge case
"manual attempt succeeds right when the timer would fire" — no duplicate refresh is
possible because the guard and the single timer slot are mutually exclusive.

**Alternatives considered**: leaving the timer alive during manual attempts (works by
accident of the guard, not by design — rejected); measuring the next schedule from
refresh *start* instead of completion (violates FR-009's wording — rejected).

## R5. Late-outcome protection: already guaranteed, no new mechanism

**Decision**: No new code for FR-008/FR-010; the existing mechanisms are reused and
pinned by tests.

**Rationale**: A target change disposes the previous controller (`SubscriptionRuntime.setTarget`),
which aborts the in-flight request and sets `#disposed`, so the late outcome is
discarded and cannot reach the state; the runtime's generation counter additionally
drops callbacks from stale controllers. When nothing is displayed (`hidden`), there is
no details view, so no refresh control exists (FR-010). Both behaviors already have
test coverage; the refresh battery adds explicit assertions on top.

**Alternatives considered**: tagging each request with a target id inside the client
(duplicated identity tracking that `setTarget` already provides — rejected).

## R6. `unsupported` outcome during a manual refresh

**Decision**: A manual attempt that returns `unsupported` follows the existing path:
state → `hidden`, scheduling stops, and the open details view closes through the normal
`sync` transition.

**Rationale**: FR-011 requires the identical retrieval path and outcome rules; the
provider disappearing mid-attempt is not a refresh-specific failure. The dialog closing
here is the target-support-loss case, not an in-flight close (FR-013 forbids closing
*while the attempt runs*, and this close happens *when it settles*).

**Alternatives considered**: keeping the stale display when the provider becomes
unsupported (would display data the server explicitly no longer supports — rejected).

## R7. Copy and focus behavior of the footer

**Decision**: New fixed English copy: `dialog.refresh` = "Refresh",
`dialog.refreshing` = "Refreshing...". The button is disabled (not hidden) while
`inFlight`. `Close` keeps `autofocus`; the Refresh button never steals focus.

**Rationale**: All visible copy is fixed English in `i18n/en.ts` (existing convention;
no localization infrastructure exists to extend). Disabled-rather-than-hidden is pinned
by the spec (the user must see that a refresh is happening). Keeping focus on `Close`
preserves today's keyboard behavior (Enter closes) and matches the minimal-change rule;
the refresh action is reachable by Tab as a normal footer button.

**Alternatives considered**: autofocus on Refresh (changes existing keyboard flow for no
requested benefit — rejected); a spinner icon (host `Button` exposes no icon slot in its
used surface; label change is sufficient — rejected).

## R8. No server/RPC changes

**Decision**: The server part, `StatusRpc`, `ProviderStatusClient`, adapters, and all
providers are untouched. Manual refresh reuses `fetchStatus` verbatim.

**Rationale**: FR-011 requires the same retrieval path; the RPC already returns the
normalized result for any provider on demand, triggered by whatever schedules a fetch.
The feature is a client-side scheduling/UX concern only.

**Alternatives considered**: a dedicated `refreshStatus` RPC with an explicit origin
field (nothing consumes the origin server-side — speculative interface growth,
rejected); batching refresh across providers (no such product concept exists — the pill
is single-target by design).
