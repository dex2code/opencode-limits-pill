# Feature Specification: Manual Refresh of Subscription Data

**Feature Branch**: `006-manual-refresh`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "Необходимо реализовать ручное обновление данных в плагине. Две возможные ситуации: 1) Плагин никогда не получал данные от API ранее - ошибка получения данных и пилюля отображает ошибку. 2) Плагин ранее получал корректные данные, но последнее обновление прошло с ошибкой - пилюля отображает последние данные и индикацию ошибки. Нужно продумать способ принудительного ручного обновления данных в обоих состояниях - по клику пользователя."

## Clarifications

### Session 2026-12-15

- Q: Когда пользователь запускает ручное обновление из детального окна пилюли, что это окно должно показывать, пока запрос выполняется? → A: Окно остаётся открытым на всё время запроса, его содержимое (данные или ошибка) не меняется; занятость выражается только на самом контроле обновления — он становится недоступным и показывает занятое состояние (например, подпись «Refreshing…»). Окно не закрывается и не переоткрывается во время попытки.
- Q: Если пользователь запустил ручное обновление, но закрыл детальное окно до завершения запроса, должна ли пилюля как-то менять свой вид, пока запрос выполняется? → A: Нет. Пилюля сохраняет ровно тот же вид, что был до запуска попытки (данные или ошибка с имеющейся индикацией); дополнительных признаков занятости на пилюле не появляется. Пилюля меняется только когда приходит результат попытки.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Retry after a total retrieval failure (Priority: P1)

A user works in an OpenCode session whose provider data has never been received: the pill shows the failure state ("Failed to get data!") with no data displayed. The user opens the pill's details view and activates an explicit refresh control. The plugin starts a new retrieval attempt immediately instead of waiting for the next scheduled refresh. If the attempt succeeds, the pill switches to the normal data display and the failure indication disappears. If the attempt fails again, the pill remains in the failure state with the indication reflecting the most recent attempt.

**Why this priority**: This is one of the two motivating situations and the most severe one: nothing but an error is displayed, and today the only recovery path is waiting up to a full refresh interval for the next automatic attempt. Without this story the feature has no value in its primary scenario.

**Independent Test**: Simulate a target whose retrieval fails from the very first attempt; activate the refresh control; verify an immediate new attempt begins; then simulate a success and verify the pill shows data, and simulate a failure and verify the failure state persists with an updated error.

**Acceptance Scenarios**:

1. **Given** the pill is in the failure state (no data ever received), **When** the user activates the refresh control, **Then** a retrieval attempt starts immediately — before the next scheduled refresh would fire — and a busy indication is shown while the attempt is in flight.
2. **Given** a manual refresh is in flight from the failure state, **When** the attempt succeeds, **Then** the pill shows the fresh data in the normal display and the failure indication is gone.
3. **Given** a manual refresh is in flight from the failure state, **When** the attempt fails, **Then** the pill stays in the failure state and the shown error corresponds to the most recent attempt.
4. **Given** a manual refresh is already in flight, **When** the user activates the refresh control again, **Then** no second attempt is started and the in-flight attempt continues undisturbed.

---

### User Story 2 - Refresh while retained data is displayed (Priority: P1)

A user sees the pill showing the last successfully received data together with the stale/failure indication — the previous refresh attempt failed, but older data exists. The user activates the same refresh control from the details view. The retained data stays visible while the new attempt is in flight (the display never blanks out). On success the pill replaces the retained data with fresh data and the stale/failure indication is removed. On failure the retained data and the failure indication remain, with the error reflecting the latest attempt.

**Why this priority**: This is the second motivating situation: the user has data on screen but cannot tell whether it is still valid and has no way to get current values before the timer fires. Recovering trustworthy data on demand is equally core to the feature.

**Independent Test**: Start from a state where a successful retrieval is followed by a failed one; activate the refresh control; verify retained data stays visible during the attempt; simulate success and verify the pill shows fresh data without any error indication; simulate failure and verify retained data and the error indication remain.

**Acceptance Scenarios**:

1. **Given** the pill shows retained data with the failure indication, **When** the user activates the refresh control, **Then** an attempt starts immediately, the retained data remains visible, and a busy indication is shown while the attempt is in flight.
2. **Given** a manual refresh is in flight from the stale state, **When** the attempt succeeds, **Then** the pill shows the fresh data, the stale and failure indications are removed, and the shown "last successful update" time corresponds to the new retrieval.
3. **Given** a manual refresh is in flight from the stale state, **When** the attempt fails, **Then** the retained data remains displayed with the failure indication, and the shown error corresponds to the most recent attempt.
4. **Given** a manual refresh is already in flight from the stale state, **When** the user activates the refresh control again, **Then** no second attempt is started.

---

### User Story 3 - Refresh healthy data on demand (Priority: P2)

While the pill shows current data without any error indication, the same refresh control is available in the details view. The user can force an immediate update (for example, after making a purchase or spending credits elsewhere) without changing the refresh-interval setting. Behavior mirrors the other states: current data stays visible during the attempt, success replaces the data, failure turns the state into the retained-data-with-error display.

**Why this priority**: Not one of the two motivating situations, but the control lives on a surface that is reachable in every data-bearing state; leaving it absent in the most common state would look like a defect and force users into workarounds (waiting for the timer or changing settings).

**Independent Test**: Start from a successful retrieval, activate the refresh control, and verify the immediate attempt, the preserved display during the attempt, and correct transitions on simulated success and failure.

**Acceptance Scenarios**:

1. **Given** the pill shows current data without error, **When** the user activates the refresh control, **Then** an attempt starts immediately and the current data remains visible with a busy indication while the attempt is in flight.
2. **Given** a manual refresh is in flight from the healthy state, **When** the attempt succeeds, **Then** the displayed data is replaced with the fresh data and the "last successful update" time is updated.
3. **Given** a manual refresh is in flight from the healthy state, **When** the attempt fails, **Then** the previously loaded data remains displayed together with the stale/failure indication — the same display as after a failed scheduled refresh.

---

### Edge Cases

- What happens when the user activates refresh repeatedly or with rapid double clicks? Only one attempt is in flight at any time; further activations while an attempt is running are ignored (the control is unavailable in its busy state).
- What happens when a scheduled refresh is already in flight and the user activates the control? The control is unavailable while any retrieval attempt is running; no second concurrent request is made, and the running attempt's outcome is applied normally.
- What happens when the active target (session, provider, or model) changes while a manual refresh is in flight? The in-flight outcome is discarded for the previous target; the new target follows its own lifecycle and the pill never shows data belonging to another target.
- What happens when the pill becomes hidden (unsupported provider, no routed session) while a manual refresh is in flight? Nothing is displayed; the late outcome must not reveal any data.
- What happens when the manual attempt succeeds at nearly the same moment the periodic timer would fire? The next scheduled refresh is measured from the manual attempt's completion, so no immediate duplicate refresh occurs.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: In the failure state (no data has ever been received for the active target), the system MUST offer the user an explicit control that triggers an immediate retrieval attempt.
- **FR-002**: In the state where retained data is displayed together with the failure indication, the same explicit refresh control MUST be available.
- **FR-003**: Activating the refresh control MUST be a single explicit user action (one click), available from the pill's details view in every state where the control exists.
- **FR-004**: While any retrieval attempt (manual or scheduled) is in flight, the system MUST show a busy indication in the details view (when open) and MUST NOT start a concurrent attempt; further activations of the control are ignored.
- **FR-005**: While a manual attempt is in flight, previously displayed data (healthy or retained) MUST remain visible; the display MUST NOT be replaced by an empty "retrieving" placeholder.
- **FR-006**: When a manual attempt succeeds, the displayed data MUST be replaced with the fresh data, all failure and stale indications MUST be cleared, and the "last successful update" time MUST reflect the new retrieval.
- **FR-007**: When a manual attempt fails, the system MUST return to the failure display when no data was ever received, or to the retained-data display with the failure indication when older data exists; the shown error MUST correspond to the most recent attempt.
- **FR-008**: The outcome of a manual attempt MUST be discarded if the active target changes before the outcome arrives.
- **FR-009**: After a manual attempt completes, the automatic refresh schedule MUST continue operating, with the next scheduled refresh measured from the manual attempt's completion.
- **FR-010**: When no supported provider target is active (nothing is displayed), no refresh control MUST be offered.
- **FR-011**: A manual refresh MUST follow the same retrieval path and outcome rules as a scheduled refresh — identical error handling, displayed content, and indications; it differs only in being user-initiated and immediate.
- **FR-012**: The refresh control MUST be available in the healthy (loaded) state as well, so the user experience is uniform across all data-bearing states.
- **FR-013**: When a manual attempt is triggered from the details view, the view MUST remain open for the entire duration of the attempt; its content (data or error) MUST NOT change, and the refresh control itself MUST become unavailable while showing the busy indication. The view MUST NOT close and re-open, and MUST NOT switch to a loading placeholder, while the attempt is in flight.
- **FR-014**: When the details view is closed while a manual attempt is in flight, the pill MUST keep exactly the display it had before the attempt started — the same data or error and its existing indication — with no additional busy cue. The pill changes only when the attempt's outcome arrives (see FR-006, FR-007).

### Key Entities *(include if feature involves data)*

- **Subscription status display**: the current visible state of the pill — retrieving, showing current data, showing failure only, or showing retained data with a failure indication; carries the displayed content, the "last successful update" time, and the latest error information.
- **Refresh attempt**: a single retrieval of provider data. Each attempt has an origin (scheduled or user-initiated), an in-flight phase with a busy indication, and exactly one outcome (success with fresh data, or failure with error information). At most one attempt runs at a time per active target.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user seeing the failure pill can start a new retrieval attempt with one click, and the outcome is reflected in the display within 1 second of the response arriving.
- **SC-002**: When a transient provider outage ends, a user with retained data on screen can obtain fresh data via one manual refresh: the retrieval starts immediately on activation and the fresh response is applied to the display within 1 second of its arrival (network latency excluded, same basis as SC-001), instead of waiting up to the full configured automatic interval (default 180 seconds) today.
- **SC-003**: 100% of refresh-control activations made while an attempt is in flight result in no additional request.
- **SC-004**: After a successful manual refresh from the retained-data state, the failure/stale indication is removed in 100% of cases and the displayed values match the latest provider response.
- **SC-005**: The refresh control is available in 100% of states where data or an error is displayed (failure, retained data, healthy data).

## Assumptions

- **Placement of the control (the design decision to think through)**: the refresh control lives in the pill's details view — the view already opened by clicking the pill in every state where refresh is needed (failure, retained data, healthy data) — as a dedicated refresh action alongside the existing close action. Pill-level click keeps its current meaning (open the details view); no secondary pill interactions (long-press, double-click) are introduced.
- Manual refresh is also offered when data is healthy; the two error situations from the input are the motivating cases, and a uniform control avoids a dead surface in the most common state (see FR-012).
- After a manual attempt completes, the automatic schedule is restarted relative to that completion (FR-009); no separate per-user rate limit is introduced beyond the single-in-flight rule.
- No changes are made to the refresh-interval setting or its defaults; manual refresh works with any configured interval.
