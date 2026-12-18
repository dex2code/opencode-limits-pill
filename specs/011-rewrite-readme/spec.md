# Feature Specification: Rewrite README for Users

**Feature Branch**: `011-rewrite-readme`

**Created**: 2026-12-18

**Status**: Draft

**Input**: User description: "Обновляем документацию: 1) README supported-platform statement всё ещё называет «Desktop 2.6.3 via @opencode/plugin@2.6.3», а опубликованный 0.8.0 пиннут на 2.6.4 — обновить statement 2) Переписать README - текст слишком нейрослопный. Напиши простым и понятным языком, сократи объем, убери то, что не нужно обычному пользователю."

## Clarifications

### Session 2026-12-18

- Q: How detailed should the rewritten README's per-provider coverage be? → A: A short
  block per provider — one concrete pill-text example plus one or two sentences on the
  details dialog; no rendered full examples, failure tables, or validation rules.
- Q: Is the 200-line bound a hard acceptance requirement? → A: No — a target: aim for
  ~200 lines; exceeding it is acceptable when FR-004's required content demands it. The
  binding metric is a reduction of more than 60% from the current ~505 lines.
- Q: Should the install section show a ready-to-run command for pinning an older
  release? → A: Yes — one concrete versioned install command per older release line
  (for example, `opencode2 plugin add opencode-limits-pill@0.7.0`).
- Q: Convert the supported-providers section to a summary table? → A: Yes — maintainer
  override on 2026-12-18 (after implementation): a four-column table (provider / billing
  / pill example / dialog summary) replaces the per-provider blocks; provider IDs stay
  omitted and rendered full examples stay forbidden.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Supported-platform statement matches the published release (Priority: P1)

A user reading the README's install section today is told the supported platform is **OpenCode Desktop 2.6.3** via `@opencode/plugin@2.6.3`. The actually published release, 0.8.0 (npm `latest`), depends on `@opencode/plugin` 2.6.4 — it targets OpenCode Desktop 2.6.4. The statement is stale, and the fallback advice is wrong twice: it directs 2.6.0–2.6.2 users to the 0.6.0 line (still correct) but says nothing about 2.6.3 users, who must now pin 0.7.0. After this feature the statement names the platform the published release actually targets and directs users on every other host release to the release line that serves it.

**Why this priority**: A wrong platform statement causes real misinstalls — a user on an unsupported Desktop release installs the latest plugin and gets undefined behavior. The debt is also explicit: feature 010's task T033 recorded the decision to keep the 2.6.4 pin and deferred this statement update to a dedicated change.

**Independent Test**: Compare every version claim in the README's install section against the npm registry (`opencode-limits-pill@0.8.0` dependencies, plus 0.7.0, 0.6.0, 0.5.0): the named platform matches the published pin, and each listed Desktop release maps to a published plugin line that serves it.

**Acceptance Scenarios**:

1. **Given** the published npm release 0.8.0 with dependency `@opencode/plugin` 2.6.4, **When** the README's install section is read, **Then** it states the current release supports OpenCode Desktop 2.6.4 and no longer names 2.6.3 as the current platform.
2. **Given** a user on OpenCode Desktop 2.6.3, **When** they read the install section, **Then** they are directed to pin release 0.7.0.
3. **Given** a user on OpenCode Desktop 2.6.0–2.6.2, **When** they read the install section, **Then** they are directed to pin release 0.6.0.
4. **Given** a user on OpenCode Desktop 2.5.1, **When** they read the install section, **Then** they are directed to the 0.5.x line (pinned install).

---

### User Story 2 - The README speaks to the ordinary user (Priority: P2)

The current README is ~505 lines in dense maintainer language: strict response-validation rules, credential resolution chains, per-condition failure tables with internal codes, dependency rules, package export maps, local-testing and fixture instructions, development scripts, and a verification-state log. An ordinary user — someone who wants to install the pill, set a refresh interval, and understand what they see — must wade through all of it. After this feature the README is short, written in plain language, and contains only what an ordinary user needs; maintainer content leaves the user's way and stays reachable in the developer-facing documentation that already exists.

**Why this priority**: This is the core of the request and delivers the bulk of the value; it builds on US1, whose corrected statement becomes part of the rewritten install section.

**Independent Test**: A reader who has never seen the project can, using only the README, (a) decide whether their provider is supported and what will be shown, (b) install, update, and remove the plugin, (c) set the refresh interval, and (d) interpret every pill state and failure message — and a maintainer can still find the removed internals in the developer documentation.

**Acceptance Scenarios**:

1. **Given** the rewritten README, **When** an ordinary user reads it, **Then** they find in plain language: what the pill and details dialog show, which providers are supported and what each displays, install/update/remove commands, the refresh-interval option with its default and accepted range, and the meaning of each pill state (unsupported provider hidden, retrieving, loaded, failed, stale).
2. **Given** the rewritten README, **When** a maintainer scans it, **Then** none of the maintainer-only content remains: no strict-validation rules, no credential-resolution chains, no failure-code tables, no architecture or dependency rules, no package export map, no local-testing or fixture instructions, no development scripts or test layout, no verification-state log.
3. **Given** the rewritten README, **When** its size is compared with the current one, **Then** it is reduced by more than 60% from ~505 lines, targeting at most 200 lines; any excess over 200 lines exists only because FR-004's required content demands it.
4. **Given** content removed by the rewrite, **When** a contributor looks for it, **Then** everything still needed for development is reachable in the developer-facing documentation (module READMEs, AGENTS.md, specs), and no developer document became stale because of the rewrite.

---

### User Story 3 - The Russian mirror stays a mirror (Priority: P3)

README.ru.md is linked from README.md as a full translation. If only the English file is rewritten, the two drift apart and the Russian reader keeps the stale platform statement and the old wall of text. After this feature the Russian README mirrors the rewritten English one: same structure, same facts, plain Russian.

**Why this priority**: Without it the fix is incomplete for a whole reader group and the stale-statement defect survives in the Russian file; but it depends on US1/US2 defining the target text.

**Independent Test**: Read README.ru.md side-by-side with README.md: structure matches section for section, and every version/platform claim in the Russian file matches the English file and the npm registry.

**Acceptance Scenarios**:

1. **Given** the rewritten README.md, **When** README.ru.md is compared with it, **Then** both files share the same section structure and the same facts, with the Russian file a faithful translation.
2. **Given** the Russian install section, **When** its platform statement is read, **Then** it names Desktop 2.6.4 via `@opencode/plugin@2.6.4` for the current release and gives the same older-release mapping as the English file.

---

### Edge Cases

- A fact in the current README cannot be confirmed from a current source. The rewrite drops or rewords it to match the sources rather than carrying it forward; nothing is invented to fill gaps.
- The Development section claims "OpenCode Desktop 2.6.3 for manual checks". If equivalent guidance survives in a developer-facing document, that document names 2.6.4 there; historical spec records (`specs/**`) keep their dated statements untouched.
- `src/gui/README.md` describes the window half as "for OpenCode Desktop 2.6.3". After the statement moves to 2.6.4, this developer-facing line receives a minimal accuracy fix so it does not become stale (Constitution IV); that file is not otherwise rewritten.
- The language switcher line (`English | Русский` / `Русский | English`) and the MIT license notice must survive the rewrite in both files.
- Spec quickstart links that disappear from the README's user-facing text remain valid in the repository — they are removed from the README, not deleted.
- npm serves the README from the published package tarball on the package page, not from the repository; the rewritten text appears there only at the next publish. No version bump or npm metadata change is in scope (FR-011).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The install section MUST state that the current release (published 0.8.0) supports OpenCode Desktop 2.6.4 (via `@opencode/plugin@2.6.4`), matching the published npm package manifest.
- **FR-002**: The install section MUST direct users on older host releases to the release line that serves them, pinned, each with a ready-to-run versioned install command: Desktop 2.6.3 → 0.7.0 (`opencode2 plugin add opencode-limits-pill@0.7.0`); Desktop 2.6.0–2.6.2 → 0.6.0 (`opencode2 plugin add opencode-limits-pill@0.6.0`); Desktop 2.5.1 → 0.5.x (`opencode2 plugin add opencode-limits-pill@0.5.0`).
- **FR-003**: The README MUST name exactly one current host release (2.6.4) as the supported platform and present other host releases only through the pinned-release mapping, following the established supported-platform statement pattern.
- **FR-004**: The README MUST cover, in plain language, exactly the user-relevant content: what the plugin shows (pill above the prompt input, details dialog), the supported-provider list as a short block per provider — one concrete pill-text example plus one or two sentences on what the details dialog shows, no rendered full examples, failure tables, or validation rules — install/update/remove commands, the refresh-interval option (name, default 180 s, accepted range 30–3600 whole seconds, where it is set), and the pill states (hidden for unsupported providers, retrieving, loaded, failed, stale) including what a failure message means for the user.
- **FR-005**: The README MUST NOT contain maintainer-only content: strict response-validation rules, credential-resolution chains, per-condition failure tables with internal codes, architecture and dependency rules, package export maps, local-testing and fixture-adapter instructions, development scripts and test layout, and the verification-state log.
- **FR-006**: Content removed per FR-005 that is still needed for development MUST remain available in the developer-facing documentation (module READMEs, AGENTS.md, the specs directory); where such a document carries a host-platform claim it MUST be updated to 2.6.4 so it does not become stale. Historical spec records are not modified.
- **FR-007**: README.ru.md MUST mirror the rewritten README.md: identical section structure and facts, a faithful plain-Russian translation.
- **FR-008**: Every factual statement in both README files MUST be traceable to a current project source (the published npm manifest, existing code, module READMEs, specs); the rewrite MUST NOT introduce claims no source supports.
- **FR-009**: The rewritten README.md MUST shrink by more than 60% from the current ~505 lines, targeting at most 200 lines; exceeding 200 lines is acceptable only when FR-004's required content cannot fit within it. README.ru.md accordingly.
- **FR-010**: The language switcher line and the MIT license notice MUST be preserved in both files.
- **FR-011**: The rewrite MUST be limited to README.md, README.ru.md, and the minimal accuracy fix described in FR-006; no other files change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user determines, within one minute of reading, whether their OpenCode Desktop release is supported and which plugin version to install; every platform claim matches the npm registry exactly.
- **SC-002**: README.md shrinks from ~505 lines by more than 60% (target: at most 200 lines), with README.ru.md mirroring it.
- **SC-003**: An ordinary user installs the plugin, sets the refresh interval, and correctly interprets every pill state and failure message using only the README — no specs or source code needed.
- **SC-004**: 100% of factual statements in both READMEs trace to a current source; zero contradictions with the published npm manifest remain.
- **SC-005**: A contributor reaches all maintainer documentation removed from the README through the developer-facing docs, and none of those documents carries a platform claim contradicting the rewritten statement.

## Assumptions

- "README" in the request covers both language files: README.md (English) and README.ru.md (Russian) are rewritten together and kept in sync.
- The current release referenced by the statement is published 0.8.0 (npm `latest`), whose pin `@opencode/plugin` 2.6.4 corresponds to OpenCode Desktop 2.6.4; the maintainer accepts this pin-based statement (the 2.6.4 bump was a deliberate pre-existing decision recorded in specs/010 T033, which explicitly deferred this statement update to a dedicated change).
- "Обычный пользователь" is an OpenCode Desktop user installing and configuring the plugin, not a plugin developer; developer content keeps living in module READMEs, AGENTS.md, and specs.
- The volume target was clarified on 2026-12-18 (see Clarifications): aim for at most 200 lines; the binding, testable metric is a reduction of more than 60% from the current ~505 lines.
- The detailed per-provider documentation (validation rules, failure matrices) stays canonical in the specs; the README links to developer documentation for contributors instead of duplicating it.
