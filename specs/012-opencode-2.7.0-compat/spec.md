# Feature Specification: Upgrade to the Latest OpenCode Host Contract and Release It (2.7.0)

**Feature Branch**: `012-opencode-2.7.0-compat`

**Created**: 2026-12-29

**Status**: Draft

**Input**: User description: "Обновляем плагин opencode до последней версии / прогоняем все тесты / коммит + push на github / выкладываем на npm тоже"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pill works on the latest OpenCode Desktop (Priority: P1)

A user running the latest OpenCode Desktop release installs (or updates to) the plugin and gets a fully working limits pill: the pill renders in the composer with current provider limit data, background refresh updates it on schedule, manual refresh works, and the dialog opens on click with the same information as before. Nothing that worked on the previously supported release is lost or broken.

**Why this priority**: a plugin that does not load or renders wrong on the latest host release is unusable; compatibility with the host the user actually runs is the core value of this change.

**Independent Test**: Can be fully tested by installing the plugin on the latest OpenCode Desktop, observing the pill, waiting for a refresh cycle, triggering a manual refresh, and opening the dialog — and delivers a working limits display for the user.

**Acceptance Scenarios**:

1. **Given** a fresh install on the latest OpenCode Desktop, **When** the user opens a session with a configured provider, **Then** the pill renders with limit data for that provider.
2. **Given** a running session, **When** the refresh interval elapses or the user triggers a manual refresh, **Then** the pill values update to the current limits without errors or duplicates.
3. **Given** a running session, **When** the user clicks the pill, **Then** the details dialog opens and closes as before, showing the same kinds of information.

---

### User Story 2 - Upgrade preserves user setup (Priority: P2)

An existing user updates the plugin (from the previous release line) on an already configured environment. Their configuration is kept without any manual re-setup, they still see exactly one pill and one refresh schedule per window, and if they later remove the plugin, no pill, dialog, or background refresh activity remains.

**Why this priority**: an upgrade that silently resets options or leaves duplicate/orphaned UI breaks trust and creates support burden; it is the main regression risk of a host-contract change, but it only matters once the plugin works on the new host (US1).

**Independent Test**: Can be fully tested by installing the previous release, setting options, updating to the new one, verifying options/UI state survived, then removing the plugin and verifying nothing remains.

**Acceptance Scenarios**:

1. **Given** a configured environment with user options set, **When** the plugin is updated to the new release, **Then** all user options are still in effect without re-entering them.
2. **Given** an updated environment that has been restarted or reloaded several times, **When** the user looks at the composer, **Then** exactly one pill and one active refresh schedule exist per window.
3. **Given** the updated plugin, **When** the user removes it, **Then** no pill, no dialog, and no background refresh activity remain in the session.

---

### User Story 3 - Users know which release serves their host and receive it via the registry (Priority: P3)

A user reading the published registry description can tell at a glance which host release this version supports and which pinned plugin line to use on an older host. A user on the supported host release gets the new version through the normal plugin update flow, and what they download is exactly the state that was verified and made public.

**Why this priority**: prevents confusion and mis-installs and makes the release trustworthy and traceable, but it only becomes relevant once the upgrade itself works (US1) and is safe (US2).

**Independent Test**: Can be fully tested by reading the published description of the new release and comparing its supported-platform statement and version against the host release it was actually verified on, and by installing the published version on the supported host.

**Acceptance Scenarios**:

1. **Given** the published description of the new release, **When** the user reads the supported-platform statement, **Then** it names exactly the host release this version was verified against — and no other as supported.
2. **Given** a user on an older, unsupported host release, **When** they read the description, **Then** it gives them a ready-to-run command installing the pinned plugin line that serves their host.
3. **Given** the published release, **When** a user installs it, **Then** the installed version matches the released version whose verification is recorded in the public repository history.

---

### Edge Cases

- What happens when the host's contract changed between the previously supported release and the latest one (an interface the pill relies on was removed, renamed, or changed behavior)? The plugin must be adapted so the pill either works exactly as before or degrades visibly but safely — the host UI must never crash, and a failure must be observable (no silently empty pill).
- What happens when a host interface the plugin depends on is deprecated but still functional in the latest release? The plugin must not build new reliance on it; the migration must not postpone a removal announced by the host.
- What happens when the user is on an in-between host version while the statement names only the latest one? The statement must direct them to the pinned plugin release that serves their host, not leave them guessing.
- What happens when the registry's `latest` host contract moves while the work is in progress (this happened during the previous compat release)? The target becomes the release actually verified against, and the published statement names exactly that one — no claims about versions that were not tested.
- What happens when publishing fails partway (network, auth, registry rejection)? The release flow must be resumable without leaving a broken or partial state on the registry's `latest`, and the local repository must stay consistent with what is published.
- What happens when the working tree contains intentionally uncommitted files unrelated to the release? They must not be swept into the release commit.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plugin MUST work fully on the latest OpenCode Desktop release: pill rendering, data retrieval for all supported providers, background and manual refresh, and the details dialog.
- **FR-002**: The plugin's host-contract dependency MUST be moved to the latest published contract release (2.7.0) as the single source of host interfaces.
- **FR-003**: The plugin MUST NOT depend on any host interface that the latest release removed or changed incompatibly; every such dependency MUST be adapted in this change.
- **FR-004**: The plugin MUST NOT newly depend on host interfaces that the latest release marks deprecated.
- **FR-005**: Updating from the previous release MUST preserve all user configuration; no option may require re-entering after the update.
- **FR-006**: After the update, there MUST be at most one pill and one refresh schedule per window, across restarts and reloads.
- **FR-007**: Removing the plugin MUST leave no pill, no dialog, and no background refresh activity.
- **FR-008**: If a pill capability relies on host behavior that changed in the latest release and cannot be restored identically, the plugin MUST degrade safely: the host UI stays stable, the pill switches to an explicit error state (an error marker in place of values), and the dialog still opens and shows error details.
- **FR-009**: All existing verification gates of the project MUST pass on the new host-contract version with no test disabled or skipped to make them pass.
- **FR-010**: The released state MUST be committed to the project's public source repository and pushed, so that the public history contains the release commit and all previously completed-but-unpushed work on the release branch.
- **FR-011**: The release MUST be published to the public package registry under the release version with its `latest` designation pointing at it, and the published artifact MUST be built from the verified release commit.
- **FR-012**: The published description MUST name exactly the host release this version was verified against (and no other as supported), MUST map older host releases to the pinned plugin lines serving them with ready-to-run commands, and MUST contain no stale version claims (every version named must match published reality).
- **FR-013**: The release version MUST follow the project's release convention for a host-contract compatibility release.

### Key Entities *(include if feature involves data)*

- **Supported platform statement**: the user-facing record of which host release this plugin version was verified against and which plugin line serves older hosts.
- **Release record**: the correspondence between the published version, the release commit it was built from, and the verified host release — so any published artifact can be traced back to exact verified source.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On the latest OpenCode Desktop release, a fresh install produces a working pill in under 2 minutes (install → pill visible with data).
- **SC-002**: 100% of the project's verification gates pass on the new host-contract version with zero skipped or disabled checks.
- **SC-003**: Updating from the previous release preserves 100% of user-configured options (verified option by option).
- **SC-004**: All previously working capabilities (pill display, per-provider data, refresh, dialog) behave identically on the new host release; a manual smoke pass on every supported provider finds zero regressions.
- **SC-005**: The published description names exactly one supported host release, directs users on other host releases to the pinned plugin line serving their host, and every version it names matches published reality.
- **SC-006**: The public source repository's release branch contains the release commit at its tip; the registry's `latest` designation equals the released version built from that same commit, so the published artifact and the public source history agree.

## Assumptions

- "Latest version" means the newest host-contract release published on the registry at the start of work: `@opencode/plugin` 2.7.0, corresponding to the OpenCode Desktop release it serves (verified via the npm registry on 2026-12-29; the local pin is 2.6.4).
- If the registry's `latest` host-contract release moves while work is in progress, the target retargets to the release actually verified against (precedent: the previous compat release retargeted 2.6.2 → 2.6.3 mid-flight when `latest` moved).
- The release version follows the established convention for compat releases (MINOR bump; precedent: 0.7.0 for Desktop 2.6.3, 0.8.0 for Desktop 2.6.4), so this release is expected to be 0.9.0; the exact number is confirmed at planning.
- The change is strictly a compatibility upgrade plus release mechanics: no new user-facing features are added; behavior stays identical unless the host forces a change (FR-008).
- Pushing the release branch publishes all local commits on it, including the completed-but-unpushed bug fix from `limits-fresh-session-error`.
- Uncommitted local workflow-infrastructure files are intentionally excluded from the release commit (maintainer's earlier decision).
- Older-host pinned mapping after this release: Desktop 2.6.4 → plugin 0.8.1, Desktop 2.6.3 → plugin 0.7.0, Desktop 2.6.0–2.6.2 → plugin 0.6.0, Desktop 2.5.1 → plugin 0.5.0.
- The current repository description still calls the published 0.8.1 line "0.8.0" in one place; FR-012's accuracy requirement covers correcting it in this release's description.
- The pending spec amendment for the optional reset instant in the Z.AI adapter spec (follow-up from `limits-fresh-session-error`) is out of scope for this feature.
