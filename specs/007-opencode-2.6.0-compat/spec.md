# Feature Specification: OpenCode Desktop 2.6.0 Compatibility

**Feature Branch**: `007-opencode-2.6.0-compat`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "Реализуем обновление плагина для совместимости с версией opencode 2.6.0"

## Clarifications

### Session 2026-12-17

- Q: Должен ли обновлённый плагин поддерживать только OpenCode Desktop 2.6.0 или также продолжать работать на 2.5.1? → A: Только OpenCode Desktop 2.6.0; поддержка интерфейса эпохи 2.5.1 прекращается, и пользователи, оставшиеся на 2.5.1, продолжают использовать текущий опубликованный релиз плагина.
- Q: Как проверять сценарий обновления с 2.5.1 (SC-004), если установки 2.5.1 нет? → A: Установка 2.5.1 недоступна; проверка выполняется вручную на свежей OpenCode Desktop 2.6.0: сохранённый интервал должен переживать обновление плагина, а отсутствующее сохранённое значение — тихо нормализоваться к умолчанию; перенос значения миграцией самого приложения (2.5.1 → 2.6.0) остаётся непроверенным.
- Q: Где живёт настраиваемый интервал обновления — host store + settings-страница или конфигурация плагина? → A: Опция `refreshIntervalSeconds` в opencode.json(c) через `ctx.options`: settings-страница и host store удалены из дизайна; значение читается при старте окна и применяется после перезапуска приложения; неверные/отсутствующие значения тихо нормализуются к 180; кастомный интервал, сохранённый релизом 0.5.x в host store, не переносится (документируется).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The pill works fully on OpenCode Desktop 2.6.0 (Priority: P1)

A user runs OpenCode Desktop 2.6.0 and installs (or updates to) the new plugin release through the standard install command. For the routed session's model whose provider is supported, the pill appears above the prompt input and behaves exactly as in the current release: it cycles through retrieving, loaded, failed, and stale states with the same labels and indications, opens the details or error dialog on activation, refreshes on schedule and on demand, and stays hidden for anything unsupported. Without this update the plugin's interface does not run on 2.6.0, so this story is the core value of the feature.

**Why this priority**: The desktop app release replaced the runtime the plugin's interface runs on, so on 2.6.0 the currently published plugin loses its interface. Restoring the working pill on the new app version is the motivating scenario; without it the plugin has no value on 2.6.0 at all.

**Independent Test**: Install the updated plugin on a fresh OpenCode Desktop 2.6.0 with a connected supported provider, select its model, and verify the full documented behavior: pill states and labels, dialog opening and in-place updates, the Refresh control, scheduled refresh, and hiding for unsupported providers. Can be fully tested without an upgrade path and delivers the working pill.

**Acceptance Scenarios**:

1. **Given** OpenCode Desktop 2.6.0 with the updated plugin installed and a supported provider connected, **When** the user selects that provider's model, **Then** the pill appears above the prompt input and reaches the loaded state with the provider's data.
2. **Given** the loaded pill on 2.6.0, **When** the user activates it (click, Enter, or Space), **Then** the details dialog opens and updates in place on refresh, with a working Refresh control and all documented close paths.
3. **Given** the updated plugin on 2.6.0, **When** a retrieval fails from the first attempt or after a success, **Then** the pill shows the failed or stale state with the same labels and indications as the current release.
4. **Given** the updated plugin on 2.6.0, **When** the session's model belongs to an unsupported provider, **Then** no pill is shown and no status requests or refresh timers run.

---

### User Story 2 - Configuration survives upgrades (Priority: P1)

A user configures the refresh interval once, as a plugin option (`refreshIntervalSeconds`) in their opencode.json(c). The desktop app auto-migrates their 2.5.1 install to 2.6.0. After installing the updated plugin release, the pill works with their configured interval: the option is user-owned configuration that survives desktop-app upgrades and plugin updates by construction, and the host records no plugin-format warnings for this plugin. A user who never configured the interval gets the default 180 seconds, as does a user of the previous plugin release whose stored customization predates this options-based configuration (documented).

**Why this priority**: Every current plugin user arrives through the upgrade path, because the app migrates 2.5.1 installs automatically and has retired its older release channels. Configuration that silently resets — or a plugin that depends on a stored value the new app version does not carry — would erode trust; user-owned configuration removes that entire failure class.

**Independent Test**: Set `refreshIntervalSeconds` in opencode.json(c) on a fresh OpenCode Desktop 2.6.0, install the plugin, and verify the refresh cadence matches the configured value; update the plugin and verify the cadence is unchanged with no plugin-format warnings in the host's logs; remove the option (or set an invalid value) and verify the cadence silently falls back to the default 180 seconds.

**Acceptance Scenarios**:

1. **Given** OpenCode Desktop 2.6.0 with `refreshIntervalSeconds` configured in opencode.json(c) and the updated plugin installed, **When** the user selects a supported provider's model, **Then** the pill works fully and refreshes at the configured interval, not the default.
2. **Given** the option is missing, malformed, or out of range, **When** the updated plugin starts on 2.6.0, **Then** the interval is silently normalized to the default 180 seconds with no error shown to the user anywhere.
3. **Given** the updated plugin running on 2.6.0, **When** the user inspects the host's logs, **Then** there are no warnings or errors attributing an outdated format to this plugin.

---

### User Story 3 - Provider behavior is unchanged on the new app version (Priority: P2)

On OpenCode Desktop 2.6.0, every supported provider behaves exactly as documented in the current release: the same pill text, the same details text, the same failure messages under the same conditions, credentials resolved per retrieval and never surfaced, and amounts displayed verbatim or rounded exactly as documented. The compatibility work must not silently alter what users see for DeepSeek, Z.AI Coding Plan, or Moonshot AI (global and China).

**Why this priority**: The feature is a compatibility update, not a behavior change; users rely on the exact displays and messages documented today. Verifying parity protects the plugin's core promise while the host platform moves underneath it. It ranks below the two stories that restore and preserve the working pill because parity is meaningful only once the pill runs on 2.6.0.

**Independent Test**: On OpenCode Desktop 2.6.0, run the documented per-provider display and failure matrix (using the manual-validation fixture where no real account is available) and compare every pill text, details text, and failure message against the current release documentation, byte-for-byte.

**Acceptance Scenarios**:

1. **Given** the updated plugin on 2.6.0, **When** any supported provider returns a valid response, **Then** the pill and details texts are identical to the current release for the same input.
2. **Given** the updated plugin on 2.6.0, **When** any documented failure condition occurs (missing or rejected credential, rate limit, unavailability, unexpected response), **Then** the dialog shows the same fixed message as the current release and no secret material appears anywhere.
3. **Given** the updated plugin on 2.6.0, **When** a provider is unsupported or identified differently, **Then** it stays hidden with zero requests, exactly as in the current release.

---

### User Story 4 - Lifecycle operations behave as documented on 2.6.0 (Priority: P3)

On OpenCode Desktop 2.6.0 the plugin's management operations keep their documented outcomes: installing brings in both halves (background data service and desktop interface), updating replaces the code while keeping saved settings and at most one pill and one refresh schedule, and removal leaves no pill, dialog, timer, or in-flight request behind. A subsequent reinstall restores full function, picking up any previously stored interval.

**Why this priority**: Expected of any maintained release and needed to keep the documented install-update-remove path trustworthy, but exercised rarely compared with everyday pill use.

**Independent Test**: On OpenCode Desktop 2.6.0, run add, update, and remove in sequence and verify each documented outcome, including that removal leaves nothing running and that reinstalling restores the working pill with the previously saved interval.

**Acceptance Scenarios**:

1. **Given** OpenCode Desktop 2.6.0 without the plugin, **When** the user installs it, **Then** both halves are active and the pill works for a supported provider.
2. **Given** the plugin installed and running on 2.6.0, **When** the user updates it, **Then** the code is replaced while the saved settings survive and no duplicate pill or second refresh schedule appears.
3. **Given** the plugin installed on 2.6.0, **When** the user removes it, **Then** no pill, dialog, timer, or in-flight request remains, and a later reinstall restores full function.

---

### Edge Cases

- What happens when the desktop app has already been upgraded to 2.6.0 but the plugin is still the previously published release? The host loads the background half and records a legacy-format warning for the interface half; the interface may not run. This is host behavior outside the plugin's control; installing the updated release is the fix, and this update does not attempt to patch the old release in place.
- What happens when the configured interval option is missing, malformed, or out of range? The plugin silently uses the default 180 seconds — no error is shown anywhere; the accepted domain is documented in the README.
- What about interval customizations stored by the previous 0.5.x release in the host store? They are not read by the options-based configuration; users re-state the interval in opencode.json(c) (documented).
- What happens when the plugin's interface half fails to start on the new app version for an unforeseen reason? The failure stays contained: the user's session, the background half, and the rest of the desktop app keep working; the plugin never breaks the host.
- What happens when no supported provider is connected on 2.6.0? No pill is shown and no requests or timers run — unchanged from the current release.
- What happens on desktop versions newer than 2.6.0? This update names and verifies 2.6.0 only; behavior on later untested versions is not guaranteed by it and will be addressed by a future update if needed.
- What happens when the plugin is hot-reloaded with the host's development flag? Plugin hot reload is host development tooling and out of product scope; the only related obligation is the existing teardown — scheduled work aborts cleanly on reload, disable, or window close.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plugin MUST install and activate on OpenCode Desktop 2.6.0 through the standard install and update commands, with both halves — the background data service and the desktop interface — loading successfully.
- **FR-002**: The plugin MUST run on OpenCode Desktop 2.6.0 in the host's current plugin format, such that the host records no warnings or errors attributing an outdated or legacy format to this plugin.
- **FR-003**: On OpenCode Desktop 2.6.0, the pill MUST present the same five states as the current release — hidden, retrieving, loaded, failed, stale — with identical labels, indications, one-line display, and click and keyboard activation.
- **FR-004**: On OpenCode Desktop 2.6.0, the details dialog MUST behave identically to the current release: openable in loaded, failed, and stale states; in-place content updates during refresh; the Refresh control with its frozen-content busy behavior; all documented close paths; and focus restoration on close as the host provides on 2.6.0 (the plugin performs no custom focus management; any host-observed deviation from the current-release behavior is recorded during validation and remediated before SC-002 sign-off).
- **FR-005**: On OpenCode Desktop 2.6.0, refresh scheduling MUST be preserved: immediate retrieval on activation, periodic refresh at the configured interval with a 180-second default, at most one retrieval attempt in flight at any time, and stale-with-error retention after a failed refresh. The configured interval is read once at window start; an interval change applies from the next app start.
- **FR-006**: The refresh interval MUST be configurable as a plugin option (`refreshIntervalSeconds`) in the user's opencode.json(c): whole seconds 30–3600 are accepted; missing, malformed, or out-of-range values MUST silently normalize to the default 180 seconds with no error shown anywhere; the accepted domain MUST be documented in the package README.
- **FR-007**: User configuration in opencode.json(c) MUST survive desktop-app upgrades and plugin updates by construction: the plugin MUST read the interval from the plugin options at startup and MUST NOT depend on any host-stored plugin setting; customizations stored by the previous (0.5.x) release in the host store MUST NOT be read — the options-based configuration replaces them, and this MUST be documented.
- **FR-008**: This update MUST NOT change provider-facing behavior: pill text, details text, failure messages and their triggering conditions, per-retrieval credential resolution, request behavior, validation strictness, and amount rendering remain identical to the current release for every supported provider.
- **FR-009**: On OpenCode Desktop 2.6.0, unsupported providers and alternate provider identifiers MUST stay hidden with zero status requests and zero refresh timers, exactly as in the current release.
- **FR-010**: On OpenCode Desktop 2.6.0, secrets (API keys, authorization headers) MUST NOT appear in the interface, remote-procedure output, error messages, logs, or persisted state, exactly as in the current release.
- **FR-011**: On OpenCode Desktop 2.6.0, the plugin lifecycle MUST match the documented outcomes of the current release: install activates both halves; update replaces code and keeps user configuration (opencode.json(c) options), with at most one pill and one refresh schedule per window; removal leaves no pill, dialog, timer, or in-flight request.
- **FR-012**: The plugin MUST remain verifiable on OpenCode Desktop 2.6.0 without real provider accounts: the documented manual-validation fixture continues to work on the new app version.
- **FR-013**: A failure of either plugin half on OpenCode Desktop 2.6.0 MUST stay contained: if the interface half fails, the user's session, the background half, and the rest of the desktop app keep working; if the background half fails, the interface shows its documented generic failure displays and the rest of the desktop app keeps working.
- **FR-014**: This update MUST target OpenCode Desktop 2.6.0 only: the desktop interface MUST NOT be expected to run on OpenCode Desktop 2.5.1, and no dual-version interface support is provided; users remaining on 2.5.1 keep the currently published plugin release.
- **FR-015**: Installing the updated package on an unsupported desktop version (OpenCode Desktop 2.5.1) is out of support scope: no legacy interface bundle is shipped, the interface half MUST NOT be expected to load, and the background half's behavior there is neither verified nor guaranteed; the package documentation MUST state this and MUST document the path for users staying on 2.5.1 (remaining on the currently published 0.5.x release, via a pinned install).
- **FR-016**: Each desktop window runs its own pill, dialog, and refresh schedule for its routed session: the single-pill/single-schedule invariant (FR-011), single-flight execution, and target disposal are scoped per window, while the configured interval and provider connections apply app-wide.
- **FR-017**: Repository documentation MUST be updated in the same change as this update: the supported-platform statements in README.md and README.ru.md name OpenCode Desktop 2.6.0, and platform notes about store persistence are re-verified against the 2.6.0 store semantics.

### Key Entities *(include if feature involves data)*

- **Persisted refresh-interval setting** → **Configured refresh interval**: the user-adjustable refresh cadence, now owned by the user as a plugin option (`refreshIntervalSeconds`) in opencode.json(c) rather than a host-stored value. This update does not introduce new data entities; the plugin persists nothing of its own, and the option survives upgrades and plugin updates by construction.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On OpenCode Desktop 2.6.0 with a connected supported provider, selecting that provider's model shows the pill within 5 seconds (provider endpoint reachable).
- **SC-002**: The documented 2.5.1 behavior matrix — all five pill states, dialog behaviors, refresh scheduling rules, and settings validation — passes manual verification on OpenCode Desktop 2.6.0 with zero behavioral differences from the current release.
- **SC-003**: Running the updated plugin on OpenCode Desktop 2.6.0 produces zero host log warnings or errors attributable to the plugin's format or compatibility.
- **SC-004**: On a fresh OpenCode Desktop 2.6.0, an interval configured in opencode.json(c) is retained across a plugin update in all verification runs (at least 3 consecutive runs), and a missing or invalid option value is silently normalized to the default 180 seconds with no error shown; configuration survives desktop-app upgrades by construction because it is user-owned (opencode.json(c)).
- **SC-005**: A first-time user on OpenCode Desktop 2.6.0 completes installation and sees loaded provider data within 2 minutes, using only the standard install command and an already connected account.
- **SC-006**: Every documented provider display and failure message produced on OpenCode Desktop 2.6.0 is byte-identical to the current release for the same inputs; for time-dependent text (last-successful-update timestamps, reset countdowns), parity means the format template is byte-identical while values reflect the actual time.

## Assumptions

- Confirmed by clarification (2026-12-17): OpenCode Desktop 2.6.0 is the only supported desktop target of this update, and support for the 2.5.1-era interface is dropped. The app migrates 2.5.1 installs automatically and has retired its older release channels, so desktop users land on 2.6.0 when they update the app; users who stay on 2.5.1 keep the currently published plugin release. Basis: the published 2.6.0 changelog, https://opencode.ai/changelog/v2.6.0.
- This is a compatibility-only update: no new user-facing features and no changes to provider requests, validation, or messages. Capabilities newly offered by the desktop 2.6.0 release are explicitly out of scope.
- The desktop 2.6.0 release keeps supporting the plugin's background half without changes (per the same changelog: background and terminal entry points keep working); the adaptation concentrates on the desktop interface half and the way the host loads it.
- The refresh interval is user-owned configuration in opencode.json(c), read via the host at window start (`ctx.options`); the plugin persists no settings of its own, and interval customizations stored by release 0.5.x in the host store are not carried over (documented per FR-006/FR-007).
- An OpenCode Desktop 2.6.0 installation is available for manual verification, including at least one connected provider account for live checks (the Moonshot live path being the existing precedent) and the manual-validation fixture for everything else.
