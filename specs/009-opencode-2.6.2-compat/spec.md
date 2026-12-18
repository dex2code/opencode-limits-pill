# Feature Specification: Update to the Latest OpenCode Plugin Release

**Feature Branch**: `009-opencode-2.6.2-compat`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "Обновляемся на последнюю версию opencode plugin"

## Clarifications

### Session 2026-12-17

- Q: Which OpenCode Desktop versions should this release's supported-platform statement
  name? → A: Only 2.6.2 — the release actually verified against; every other host
  release is directed to the pinned plugin release that serves it (0.6.0 for earlier
  Desktop 2.6.x, 0.5.x for Desktop 2.5.1).
- Q: If a pill capability cannot be restored identically on the new host, what should
  the visible degraded state look like? → A: The pill switches to an explicit error
  state (an error marker in place of values); the dialog still opens and shows error
  details.

### Session 2026-12-18

- Q: The npm `latest` moved from 2.6.2 to 2.6.3 during implementation (the T001 setup
  guard fired) — which host release does this release target? → A: 2.6.3 — the release
  actually verified against; Desktop 2.6.0–2.6.2 are directed to the pinned published
  0.6.0 line, Desktop 2.5.1 to the 0.5.x line. The move was verified payload-identical
  by npm tarball diff (research §R1/§R8).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pill works on the latest OpenCode Desktop (Priority: P1)

A user running the latest OpenCode Desktop release installs the plugin and gets a fully
working limits pill: the pill renders in the composer with current provider limit data,
background refresh updates it on schedule, and the dialog opens on click with the same
information as before the upgrade. Nothing that worked on the previous supported release
is lost or broken.

**Why this priority**: a plugin that does not load or renders wrong on the latest host
release is unusable; compatibility with the host the user actually runs is the core
value of this change.

**Independent Test**: Can be fully tested by installing the plugin on the latest
OpenCode Desktop, observing the pill, waiting for a refresh cycle, and opening the
dialog — and delivers a working limits display for the user.

**Acceptance Scenarios**:

1. **Given** a fresh install on the latest OpenCode Desktop, **When** the user opens a
   session with a configured provider, **Then** the pill renders with limit data for
   that provider.
2. **Given** a running session, **When** the refresh interval elapses (or the user
   triggers a manual refresh), **Then** the pill values update to the current limits
   without errors or duplicates.
3. **Given** a running session, **When** the user clicks the pill, **Then** the details
   dialog opens and closes as before, showing the same kinds of information.

---

### User Story 2 - Upgrade preserves user setup (Priority: P2)

An existing user updates the plugin (from the previous release line) on an already
configured environment. Their configuration is kept without any manual re-setup, they
still see exactly one pill and one refresh schedule per window, and if they later remove
the plugin, no pill, dialog, or background refresh activity remains.

**Why this priority**: an upgrade that silently resets options or leaves duplicate/
orphaned UI breaks trust and creates support burden; it is the main regression risk of
a host-contract change, but it only matters once the plugin works on the new host (US1).

**Independent Test**: Can be fully tested by installing the previous release, setting
options, updating to the new one, verifying options/UI state survived, then removing
the plugin and verifying nothing remains.

**Acceptance Scenarios**:

1. **Given** a configured environment with user options set, **When** the plugin is
   updated to the new release, **Then** all user options are still in effect without
   re-entering them.
2. **Given** an updated environment that has been restarted or reloaded several times,
   **When** the user looks at the composer, **Then** exactly one pill and one active
   refresh schedule exist per window.
3. **Given** the updated plugin, **When** the user removes it, **Then** no pill, no
   dialog, and no background refresh activity remain in the session.

---

### User Story 3 - Users know which platform version is supported (Priority: P3)

A user reading the plugin's published description can tell at a glance which host
release this version supports and what to do if they are on an older host (stay on an
older plugin line, pinned). The statement is accurate for this release — no user is left
guessing after a failed or degraded install.

**Why this priority**: prevents confusion and mis-installs, but only becomes relevant
once the upgrade itself is done and verified.

**Independent Test**: Can be fully tested by reading the published description of the
new release and comparing its supported-platform statement against the version it was
actually verified on.

**Acceptance Scenarios**:

1. **Given** the published description of the new release, **When** the user reads the
   supported-platform statement, **Then** it names the latest host release this version
   was verified against.
2. **Given** a user on an older, unsupported host release, **When** they read the
   description, **Then** it tells them which plugin line to pin for their host.

---

### Edge Cases

- What happens when the host's GUI contract changed between the previously supported
  release and the latest one (for example, a host interface the pill relies on was
  removed, renamed, or changed behavior)? The plugin must be adapted so the pill either
  works exactly as before or degrades visibly but safely — the host UI must never
  crash, and a failure must be observable (no silently empty pill).
- What happens when a host interface the plugin depends on is deprecated but still
  functional in the latest release? The plugin must not build new reliance on it; the
  migration must not postpone a removal announced by the host.
- What happens when the user is on an in-between host version (for example, Desktop
  2.6.0–2.6.2 while the statement names only 2.6.3)? The statement must direct them
  to the pinned plugin release that serves their host (0.6.0 for earlier Desktop
  2.6.x), not leave them guessing.
- What happens when the update runs while a session is active (pill already mounted,
  refresh scheduled)? The update must not leave a duplicate pill or a second schedule.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plugin MUST work fully on the latest OpenCode Desktop release
  (2.6.3): pill rendering, data retrieval for all supported providers, background and
  manual refresh, and the details dialog.
- **FR-002**: The plugin's host-contract dependency MUST be moved to the latest
  published plugin release (2.6.3) as the single source of host interfaces.
- **FR-003**: The plugin MUST NOT depend on any host interface that the latest release
  removed or changed incompatibly; every such dependency MUST be adapted in this change.
- **FR-004**: The plugin MUST NOT newly depend on host interfaces that the latest
  release marks deprecated.
- **FR-005**: Updating from the previous release MUST preserve all user configuration;
  no option may require re-entering after the update.
- **FR-006**: After the update, there MUST be at most one pill and one refresh schedule
  per window, across restarts and reloads.
- **FR-007**: Removing the plugin MUST leave no pill, no dialog, and no background
  refresh activity.
- **FR-008**: If a pill capability relies on host GUI behavior that changed in the
  latest release and cannot be restored identically, the plugin MUST degrade safely:
  the host UI stays stable, the pill switches to an explicit error state (an error
  marker in place of values), and the dialog still opens and shows error details.
- **FR-009**: The published user documentation MUST name exactly the host release this
  version was verified against (2.6.3 — and no other host release as supported) and
  direct users on other host releases to the pinned plugin release that serves their
  host.
- **FR-010**: All existing verification gates of the project MUST pass on the new
  host-contract version with no test disabled or skipped to make them pass.

### Key Entities

- **Supported platform statement**: the user-facing record of which host release this
  plugin version was verified against and which plugin line serves older hosts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On the latest OpenCode Desktop release, a fresh install produces a
  working pill in under 2 minutes (install → pill visible with data).
- **SC-002**: 100% of the project's verification gates pass on the new host-contract
  version with zero skipped or disabled checks.
- **SC-003**: Updating from the previous release preserves 100% of user-configured
  options (verified option by option).
- **SC-004**: All previously working capabilities (pill display, per-provider data,
  refresh, dialog) behave identically on the new host release; a manual smoke pass on
  every supported provider finds zero regressions.
- **SC-005**: The published description names exactly one supported host release
  (2.6.3), directs users on other host releases to the pinned plugin release serving
  their host, and matches what was actually tested.

## Assumptions

- "Latest version" means the newest release published on the plugin host-contract
  package registry: `@opencode/plugin` 2.6.3, corresponding to OpenCode Desktop 2.6.3
  (retargeted from 2.6.2 on 2026-12-18, when `latest` moved during implementation;
  verified via the npm registry).
- The change is strictly a compatibility upgrade: no new user-facing features are
  added; behavior stays identical unless the host forces a change (FR-008).
- The supported-platform statement names exactly one verified host release (2.6.3);
  compatibility with earlier Desktop 2.6.x releases is neither claimed nor tested by
  this release (clarified 2026-12-17; retargeted 2.6.2 → 2.6.3 on 2026-12-18).
- OpenCode Desktop 2.5.1 remains unsupported by this line (users there stay on the
  published 0.5.x plugin line, pinned), consistent with the current release policy.
- The exact changes between the previously pinned 2.6.0 and the target 2.6.3 were
  analyzed during planning by npm tarball diff (research §R1/§R8); this spec defines
  the required outcome, not the migration steps.
