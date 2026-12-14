# Feature Specification: Provider-Aware Subscription Limits Pill

**Feature Branch**: `001-provider-limits-pill`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "Create the foundation of an OpenCode Desktop plugin that shows the current paid-subscription limits or balance for the active session's provider. The plugin is installed, updated, and removed with native `opencode2 plugin` commands. Provider support is modular: one adapter per provider normalizes provider-specific information into display-ready text for a pill above the prompt input and a details modal. The pill is hidden for unknown providers. Status refreshes on a configurable interval, default 180 seconds. Provider API integration is out of scope at this stage."

## Clarifications

### Session 2026-12-13

- Q: Should this stage ship concrete provider adapters that make the pill visible, or only the adapter mechanism and a test adapter? → A: Only the adapter contract, registry, and a non-production test adapter; no production provider adapters are shipped.
- Q: Should future provider adapters be built into the main plugin package, loaded at runtime as separate packages, or support both? → A: Built-in only; adapters are part of the main plugin package and a new adapter requires a plugin release.
- Q: If a refresh fails after a successful status was shown, should the pill keep the last known status with a stale marker, replace it with unavailable text, or hide? → A: Keep the last successful text and show an explicit stale indication until a refresh succeeds.
- Q: On returning to a provider with a previous status, should the pill show cached data or start a fresh retrieval? → A: Stateless across provider switches: no previous provider state is kept; the new provider starts at "Retrieving data..." with no modal on click. A first-retrieval failure shows "Failed to get data!" and a click opens the error details; success shows short text and a click opens the detailed data. A periodic failure after success keeps the last successful data with a stale indicator and adds the error reason to the modal.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See subscription status for the active provider (Priority: P1)

A user works in an OpenCode Desktop session. When the session's selected model belongs to a provider the plugin supports, a compact pill appears above the prompt input. The pill starts with `Retrieving data...`. When data arrives, it shows the adapter-provided short status; when the first retrieval fails, it shows `Failed to get data!`. When the user switches to a session or model from an unsupported provider, the pill disappears.

**Why this priority**: The pill is the primary value of the plugin and the foundation for every other interaction.

**Independent Test**: Register a non-production provider adapter that returns fixed short text and can simulate failures. Open a session whose selected model belongs to that provider and verify the pill moves from `Retrieving data...` to the supplied text. Simulate an initial failure and verify `Failed to get data!`. Switch to a model from a provider without an adapter and verify the pill disappears. No live provider API or credentials are required.

**Acceptance Scenarios**:

1. **Given** an active session whose selected model belongs to a supported provider, **When** the session is selected, **Then** the pill appears above the prompt input with `Retrieving data...` and activation does not open the modal.
2. **Given** a supported provider whose first retrieval succeeds, **When** the response arrives, **Then** the pill shows the adapter-provided short text.
3. **Given** a supported provider whose first retrieval fails, **When** the failure is reported, **Then** the pill shows `Failed to get data!` and remains visible.
4. **Given** an active session whose provider has no registered adapter, **When** the session is selected, **Then** no pill is shown and no error is presented to the user.
5. **Given** a visible pill for Provider A, **When** the user switches to a session or model from unsupported Provider B, **Then** the pill hides and no content from Provider A remains visible.
6. **Given** no active session or no selected model, **When** the plugin evaluates the current context, **Then** no pill is shown.
7. **Given** a successful status from a periodic refresh, **When** the next periodic refresh fails, **Then** the pill keeps the last successful short text and shows an explicit stale indication until a later refresh succeeds.
8. **Given** a stale status, **When** the next refresh succeeds, **Then** the pill shows the new short text and the stale indication clears.
9. **Given** a visible pill for supported Provider A, **When** the user switches to supported Provider B, **Then** the pill shows `Retrieving data...` for Provider B and no content from Provider A remains visible.
10. **Given** a pill in the failed state, **When** a later automatic retrieval succeeds, **Then** the pill shows the new short text and leaves the failed state.

---

### User Story 2 - Open expanded subscription details (Priority: P2)

A user opens a small modal by activating the pill when it is in the loaded, failed, or stale state. During `Retrieving data...`, activation does nothing. The modal shows the expanded subscription text for loaded data, error details for a first-retrieval failure, or both the last detailed text and the error reason for stale data.

**Why this priority**: The pill is intentionally compact; the modal provides the detailed view users need for providers with richer subscription parameters and for failure diagnosis.

**Independent Test**: With a visible pill from a provider adapter that supplies distinct short and detailed text plus a controllable error, activate the pill in each state. Verify loaded, failed, and stale content; verify that activation during retrieval does nothing; verify every close method; verify refresh updates while the modal is open.

**Acceptance Scenarios**:

1. **Given** a pill in the loaded state, **When** the user clicks it, **Then** a modal opens showing the adapter-provided detailed text for the active provider.
2. **Given** a pill in the failed state, **When** the user clicks it, **Then** a modal opens showing the error details for the failed retrieval.
3. **Given** a pill in the stale state, **When** the user clicks it, **Then** a modal opens showing the last successful detailed text together with the error reason that caused the stale state.
4. **Given** a pill in the retrieving state, **When** the user clicks it or presses Enter or Space, **Then** no modal opens.
5. **Given** a focused pill in the loaded, failed, or stale state, **When** the user presses Enter or Space, **Then** the modal opens with the same content as a mouse click.
6. **Given** an open modal, **When** the user activates the close control, presses Escape, or clicks outside the modal, **Then** the modal closes and focus moves to the pill that opened the modal while its element is still mounted; if that pill is no longer mounted or no pill is visible, focus moves to the prompt input.
7. **Given** an open modal, **When** a scheduled refresh returns new data for the same provider, **Then** the modal content updates without closing or reopening.
8. **Given** an open modal for Provider A, **When** the active session, model, or provider changes, **Then** the modal closes, no content from the previous selection remains visible, and focus moves to the new target's pill when its element is still mounted (for example on a model or provider change in the same session), or to the prompt input when a session change remounts the host's session screen or the new target has no pill.
9. **Given** adapter text longer than the modal viewport, **When** the modal opens, **Then** the text wraps or scrolls without breaking the modal layout.
10. **Given** an open modal in the failed state, **When** a later automatic retrieval succeeds, **Then** the modal updates to the detailed data without closing.

---

### User Story 3 - Keep subscription status current (Priority: P3)

The plugin retrieves subscription status when a supported provider becomes active and refreshes it automatically at the configured interval. A failed periodic refresh preserves the last successful status as stale and records the error reason; the next successful refresh restores the normal state.

**Why this priority**: Subscription limits change over time; stale data would make the pill misleading. The interval is configurable so users can balance freshness against provider rate limits.

**Independent Test**: With a provider adapter that records refresh attempts and can fail on demand, observe the immediate retrieval on activation and subsequent refreshes at the default interval. Change the setting to another accepted value and verify the cadence changes without a restart. Fail a refresh after success and verify stale content plus the error reason; succeed again and verify the stale indication clears.

**Acceptance Scenarios**:

1. **Given** a supported provider becomes active, **When** the plugin starts tracking that provider, **Then** it requests data immediately and then once every 180 seconds by default.
2. **Given** a user changes the refresh interval to an accepted value, **When** the setting is saved, **Then** subsequent refreshes use the new interval without an application restart.
3. **Given** a refresh interval outside the accepted range or a non-numeric value, **When** the user tries to save it, **Then** the value is rejected and the previously active interval remains unchanged.
4. **Given** no supported provider is active, **When** the refresh interval elapses, **Then** no status refresh is performed.
5. **Given** a refresh is still in progress, **When** the next interval elapses, **Then** no overlapping refresh starts and the next refresh is scheduled after the current one completes.
6. **Given** a saved refresh interval, **When** the application restarts or the plugin is updated, **Then** the saved interval is preserved.
7. **Given** a loaded status, **When** a periodic refresh fails, **Then** the last successful short and detailed text remain available, the pill shows a stale indication, and the modal shows the error reason.
8. **Given** a stale status, **When** the next periodic refresh succeeds, **Then** the new data replaces the stale content and the stale indication clears.

---

### User Story 4 - Manage the plugin with native commands (Priority: P4)

A user installs, updates, and removes the plugin with the native OpenCode Desktop commands and does not need to edit files or restart manually beyond what the platform requires.

**Why this priority**: Native lifecycle management is the distribution path for every other capability; it must be reliable before provider adapters are added.

**Independent Test**: On a clean installation, run the add, update, and remove commands in sequence. Verify the plugin becomes available, an update preserves the refresh setting, removal leaves no pill, modal, or background refresh activity, and reinstalling retains the saved refresh interval (or starts at 180 when none was saved).

**Acceptance Scenarios**:

1. **Given** the plugin is not installed, **When** the user runs `opencode2 plugin add opencode-limits-pill`, **Then** the plugin is installed and becomes available in OpenCode Desktop without manual file changes.
2. **Given** an installed plugin with a non-default refresh interval, **When** the user runs `opencode2 plugin update opencode-limits-pill`, **Then** the plugin is updated and the refresh interval is preserved.
3. **Given** an installed plugin, **When** the user runs `opencode2 plugin remove opencode-limits-pill`, **Then** the plugin is removed and no pill, modal, background refresh, or other plugin-owned runtime state remains.
4. **Given** the plugin was removed, **When** the user installs it again, **Then** it retains the refresh interval saved before removal (or starts with the 180-second default when no value was saved) and otherwise behaves as a clean installation.

---

### Edge Cases

- A refresh response for Provider A arrives after the user has switched to Provider B. The late response MUST NOT replace Provider B's content.
- The user switches providers rapidly before the first retrieval completes. The pill MUST always show the current provider's retrieving, loaded, failed, or stale state, never content from a previous provider.
- Switching sessions or providers is stateless: the previous provider's snapshot MUST be discarded and the new provider MUST start in the retrieving state.
- A first retrieval fails. The plugin MUST show `Failed to get data!` and MUST NOT show a blank pill or silently hide the failure.
- An adapter returns empty, whitespace-only, or otherwise invalid display text. The plugin MUST treat this as a failed retrieval, show `Failed to get data!`, and expose the available error details in the modal.
- A periodic refresh fails after a successful status. The plugin MUST keep the last successful short and detailed text, mark the pill stale, and show the error reason in the modal. A later successful refresh clears the stale indication.
- Adapter text is much longer than the pill or modal can display. The pill stays on one line with truncation and the composer bounding box stays identical to the no-pill baseline; the modal wraps or scrolls without changing that layout.
- The user changes the refresh interval while the modal is open. The new interval applies to subsequent refreshes; the open modal keeps updating.
- The user switches between sessions that use the same provider. The plugin starts a new retrieval and does not reuse the previous session's snapshot.
- The application starts with an unsupported provider already selected. No pill is shown until a supported provider becomes active.
- The plugin is updated while a session is active. The updated plugin exposes at most one pill and one refresh schedule.
- The active session, model, or provider changes while the modal is open. The modal closes before the new pill can open it again.
- The error details are unavailable. The failed modal MUST show the fixed fallback `Subscription data could not be retrieved.` instead of an empty body.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plugin MUST be installable in OpenCode Desktop with `opencode2 plugin add opencode-limits-pill` without manual file changes.
- **FR-002**: The plugin MUST be updatable with `opencode2 plugin update opencode-limits-pill`; an update MUST preserve saved plugin settings and require no manual migration.
- **FR-003**: The plugin MUST be removable with `opencode2 plugin remove opencode-limits-pill`; after removal no pill, modal, background refresh, or other plugin-owned runtime state remains.
- **FR-004**: The plugin MUST derive the active provider identifier from the model selected in the active session.
- **FR-005**: The plugin MUST support a provider adapter registry containing at most one adapter per provider identifier. Registering a duplicate MUST NOT create a second active adapter; the existing registration MUST remain authoritative.
- **FR-006**: Each provider adapter MUST normalize provider-specific subscription information into display-ready short text for the pill, display-ready detailed text for the modal, and a human-readable error reason when retrieval fails. The plugin core MUST NOT parse, recalculate, or reinterpret provider-specific subscription values.
- **FR-007**: Adding a new provider adapter MUST require only the new adapter and its registration; it MUST NOT require changes to session tracking, pill rendering, modal rendering, settings, or refresh behavior.
- **FR-008**: When the active provider has a registered adapter, the plugin MUST display the pill above the prompt input.
- **FR-009**: When the active provider has no registered adapter, or when no session or model is active, the plugin MUST hide the pill and MUST NOT schedule status refreshes.
- **FR-010**: When the active session or model changes, the plugin MUST discard the previous provider's snapshot, reflect the new provider, and start the new provider in the retrieving state.
- **FR-011**: The plugin MUST open the modal when the user clicks or keyboard-activates a pill in the loaded, failed, or stale state. Activation MUST NOT open the modal while the pill is retrieving.
- **FR-012**: The modal MUST show the adapter-provided detailed text in the loaded state, the error details in the failed state, and both the last successful detailed text and the error reason in the stale state. If error details are missing, empty, or whitespace-only, the modal MUST show the fixed fallback `Subscription data could not be retrieved.`
- **FR-013**: The modal MUST close when the user activates the close control, presses Escape, or clicks outside the modal. A provider, session, or model change MUST also close the modal.
- **FR-014**: While the modal is open, refreshed status content for the same provider MUST update the modal without closing or reopening it. A periodic refresh that fails after a successful status MUST update the open modal to the stale presentation and error reason.
- **FR-015**: The plugin MUST request data immediately when a supported provider becomes active, then at the configured interval; the default interval MUST be 180 seconds.
- **FR-016**: The refresh interval MUST be user-configurable as a whole number of seconds from 30 to 3600 inclusive, persist across application restarts, plugin updates, and reinstalls, and apply without an application restart. Invalid values MUST be rejected and the previously active interval MUST remain unchanged.
- **FR-017**: The plugin MUST allow at most one status refresh in flight for the active provider. A refresh response for a provider that is no longer active MUST be discarded.
- **FR-018**: For a recognized provider the plugin MUST use exactly these pill states: retrieving (`Retrieving data...`), loaded (adapter-provided short text), failed (`Failed to get data!`), stale (last successful short text plus a stale indication), and hidden (no adapter or no active session/model).
- **FR-019**: The pill MUST render on exactly one line; its height MUST be the host's single-line pill height. For the same session and window size, the composer's bounding box (width, height, and position) MUST be identical to the no-pill baseline while the pill is visible, including with the longest tested adapter text. Overflow MUST be truncated in the pill while the full text remains available in the modal. The modal MUST wrap or scroll long text.
- **FR-020**: The pill MUST be reachable and activatable by keyboard. The modal MUST receive focus when opened. On every close path, focus MUST move to the visible pill for the current target while its element is still mounted; when no pill is visible, or when a session change remounts the host's session screen so the opening pill element is gone, focus MUST move to the prompt input.
- **FR-021**: The plugin MUST expose the refresh interval setting in its user-facing plugin settings and MUST validate changes before applying them.
- **FR-022**: The production plugin MUST contain no concrete provider adapter in this stage; only the adapter contract, registry, and a non-production test adapter are delivered.
- **FR-023**: Provider adapters MUST be built-in modules of the main plugin package. The plugin MUST NOT discover or load adapter code from external packages at runtime in this stage.
- **FR-024**: When a periodic refresh fails after a successful status, the plugin MUST keep the last successful short and detailed text, show an explicit stale indication in the pill and modal, and include the error reason in the modal. The stale indication MUST clear after the next successful refresh. A refresh failure MUST NOT be treated as a first-retrieval failure.
- **FR-025**: When the first retrieval for the active provider fails, the plugin MUST show `Failed to get data!` in the pill. Activating the failed pill MUST open the modal with the available error details or the fixed fallback `Subscription data could not be retrieved.`
- **FR-026**: The plugin MUST treat empty, whitespace-only, or otherwise invalid adapter display text as a failed retrieval rather than a loaded or hidden state.
- **FR-027**: After a first-retrieval failure, the plugin MUST keep the failed presentation during automatic retries until a retrieval succeeds. A repeated failure MUST update the error details in the open modal. A successful retry MUST transition the pill to the loaded state and update the modal if it is open.

### Key Entities

- **Active Session Context**: The currently selected session and model, including the provider identifier used to select an adapter.
- **Provider Adapter**: A provider-specific module built into the main plugin package that knows one provider identifier and supplies display-ready short and detailed text plus a human-readable error reason. It owns all provider-specific normalization.
- **Subscription Snapshot**: The latest successful short and detailed text for the active provider, the time of the last successful update, a stale flag, and the last error reason when stale. The snapshot is discarded when the active session or provider changes.
- **Error Detail**: A human-readable reason for a failed retrieval, such as a server error or timeout.
- **Plugin Settings**: User-configurable plugin options, currently the refresh interval in seconds with a default of 180.
- **Refresh Schedule**: The active provider, configured interval, last refresh attempt, and in-flight state that prevents overlapping requests.
- **Pill**: The compact status surface above the prompt input, with retrieving, loaded, failed, stale, and hidden states.
- **Details Modal**: The expanded informational surface opened from the pill, with loaded, failed, stale, and closed states.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All three native lifecycle commands succeed on a clean installation; after removal, a verification pass finds zero plugin-owned pills, modals, or background refresh activity.
- **SC-002**: For every provider in the supported test matrix, the pill appears within 1 second, measured from the session or model selection event that makes the target active until the pill is first visible; for every provider without an adapter, the pill is absent in 100% of test cases.
- **SC-003**: Across at least 100 session and model switches, including rapid switches, zero cases display content belonging to a previous provider.
- **SC-004**: Adding a new test provider adapter requires changes only to the new adapter and its registration; existing tests for session tracking, pill, modal, settings, and refresh pass unchanged.
- **SC-005**: With the default setting, refreshes occur at 180 seconds plus or minus 5 seconds; every accepted configured interval is honored within one refresh cycle.
- **SC-006**: The modal opens within 1 second of activation in 100% of loaded, failed, and stale cases; activation in the retrieving state opens the modal in 0% of cases.
- **SC-007**: Every state in the closed matrix in `contracts/ui-state.md` — pill states (retrieving, loaded, failed, stale, hidden) and dialog states (closed, loaded, failed, stale; retrieving is not openable) — behaves as specified in 100% of state tests, with no blank surfaces.
- **SC-008**: The longest tested adapter text leaves the pill at the host's single-line height and the composer bounding box (width, height, and position) identical to the no-pill baseline; the modal remains readable through wrapping or scrolling.
- **SC-009**: Saved refresh intervals survive 100% of application restart, plugin update, and reinstall tests; invalid values are rejected without changing the active interval in 100% of validation tests.
- **SC-010**: 100% of keyboard acceptance tests pass for opening and closing the modal, returning focus to the current target's pill while its element is still mounted, and moving focus to the prompt input when no pill is visible or a session change has remounted the session screen.
- **SC-011**: The delivered production plugin contains zero concrete provider adapters; 100% of supported-provider acceptance behavior is exercised through the non-production test adapter.
- **SC-012**: The production plugin contains no runtime adapter-discovery or external-adapter loading path; 100% of registered adapters are built-in modules of the main package.
- **SC-013**: In 100% of failure-after-success tests, the last successful short text remains visible in the pill with a stale indication, the detailed text remains available in the modal with the error reason, and the next successful refresh clears the stale state.
- **SC-014**: In 100% of session and provider switches, no previous provider content is displayed and the new pill starts in the retrieving state; zero cross-provider state leaks occur.
- **SC-015**: In 100% of first-retrieval failure tests, the pill shows `Failed to get data!` and activation opens the error-details modal; empty or invalid adapter text follows the same failure path.
- **SC-016**: In 100% of successful retrieval tests, the pill shows the adapter-provided short text and activation opens the modal with the adapter-provided detailed text.
- **SC-017**: In 100% of failure-then-success tests, the pill transitions from the failed state to the loaded state and an open error modal updates to the detailed data.
- **SC-018**: In 100% of repeated-failure tests with an open error modal, the modal shows the latest error details.
- **SC-019**: In 100% of duplicate-registration tests, exactly one adapter remains active for the provider identifier.

### Out of Scope

- Live provider API clients, authentication, credential storage, network calls, rate-limit handling, and subscription quota calculations.
- Any concrete provider adapters for z.ai, DeepSeek, or any other provider, including non-live skeletons; this stage delivers only the adapter contract, registry, and a non-production test adapter.
- Runtime discovery and loading of external adapter packages; provider adapters are built-in and shipped with the main plugin package.
- Persistent status caching across sessions, provider switches, or application restarts; the model is stateless across those boundaries.
- Historical usage views, charts, alerts, notifications, and a manual refresh control.
- Aggregation of multiple providers or multiple sessions into one status view.
- Implementation of the `opencode2 plugin` commands themselves; the plugin depends on the platform-provided lifecycle commands.
- Detailed visual design such as colors, typography, dimensions, and animation beyond the behavior and layout constraints in this specification.
- Telemetry, analytics, and crash reporting.

## Assumptions

- OpenCode Desktop exposes the active session, its selected model, the provider identifier, a UI slot above the prompt input, and a modal surface that a plugin can use. The composer pill surface is a one-line row that does not change the composer bounding box when a pill is shown or its text changes. If any of these capabilities is missing, the corresponding user story is blocked at the platform integration boundary.
- OpenCode Desktop keys the session screen by session, so a session change unmounts and remounts the composer pill; the GUI SDK exposes no API to focus a newly mounted pill. Focus restoration therefore focuses the current target's pill while its element is still mounted and falls back to the prompt input after a session remount.
- The `opencode2 plugin` lifecycle commands are provided by OpenCode Desktop; the plugin only needs to be packaged and registered in a form those commands accept.
- OpenCode Desktop provides a user-facing plugin settings surface or configuration mechanism for the refresh interval; the exact presentation is decided during planning.
- This stage does not include live provider integrations or concrete provider adapters. Supported-provider behavior is validated with a non-production test adapter that supplies fixed display text and controllable errors; all production and non-live provider adapters are follow-up work.
- Only one session is active at a time; the plugin does not aggregate or compare providers.
- The refresh interval is measured from the completion of one refresh to the start of the next. Accepted values are whole seconds from 30 to 3600; the default is 180.
- Adapter-provided subscription text and error reasons are final display content and are shown verbatim. The plugin core adds only the fixed state labels `Retrieving data...` and `Failed to get data!`, the fixed failure fallback `Subscription data could not be retrieved.`, and the stale indication.
- The stale indication is generic plugin chrome based on the time of the last successful refresh; it does not modify the adapter-provided text.
- No status snapshot is kept across session or provider switches. Each activation starts with a fresh retrieval and the retrieving state.
- A retry after a first-retrieval failure keeps the failed presentation until a retrieval succeeds; it does not revert to the retrieving state.
- A periodic refresh does not replace loaded content with the retrieving state; the pill keeps the current loaded or stale presentation until the refresh completes.
- Error details are adapter-provided when available; if they are missing, empty, or whitespace-only, the modal shows the fixed fallback `Subscription data could not be retrieved.`
- The plugin does not log adapter-provided subscription text or error details; diagnostics may record only non-sensitive state transitions.
- The modal is informational only; it contains no actions other than closing.
- Plugin settings persist across updates, restarts, and reinstalls. OpenCode Desktop 2.5.1 does not clear the plugin-scoped `Store.global` on `opencode2 plugin remove` (verified in research D9), so a reinstall retains the saved refresh interval; a fresh install with no stored value starts at the 180-second default. Removal still leaves no runtime pill, modal, or background refresh (FR-003).
- Provider adapters are built into the main plugin package and registered explicitly by provider identifier; adding an adapter requires a plugin release, and the plugin does not discover provider APIs automatically.
- Network availability, provider credentials, and provider-side errors are adapter concerns and are outside this stage.
