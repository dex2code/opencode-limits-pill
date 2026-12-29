# Quickstart: OpenCode Desktop 2.7.0 Compatibility and Release (0.9.0)

Feature: `/specs/012-opencode-2.7.0-compat/spec.md` · Date: 2026-12-29

Runnable validation for the compatibility update and its release (SC-001…SC-006).
References: [contracts/platform-compat.md](./contracts/platform-compat.md),
[data-model.md](./data-model.md),
[specs/007-opencode-2.6.0-compat/quickstart.md](../007-opencode-2.6.0-compat/quickstart.md)
(full state-matrix details — reused as-is). Implementation details belong in `tasks.md`.

## Prerequisites

- Node.js >= 22.12, Bun 1.4.5.
- **OpenCode Desktop 2.7.0** (`opencode2 --version` → `2.7.0`): the local machine may
  still run 2.6.6 — update the app first (research §R3/§R8). Older Desktops keep their
  pinned plugin lines per [contracts/platform-compat.md](./contracts/platform-compat.md)
  and are not used for this validation.
- `opencode2` on `PATH` for the lifecycle script; plugin console available
  (View → plugin console) for warning checks.
- Maintainer npm credentials for `opencode-limits-pill` (2FA/OTP may prompt during
  publish).
- Optional: one connected provider account (e.g. Moonshot) for a live retrieval
  spot-check; everything else uses the fixture plugin.

## Setup guard (spec Assumption; spec 009 §R8 precedent)

```bash
npm view @opencode/plugin dist-tags.latest   # expect 2.7.0
npm view opencode-limits-pill dist-tags.latest   # expect 0.8.1 (the line being superseded)
```

If `latest` moved beyond 2.7.0: re-run research §R1's tarball diff on the new pair and
retarget the statement to the Desktop release actually verified — with user approval —
before any other step.

## Build and automated gates (SC-002, FR-002, FR-009)

```bash
bun install          # regenerates bun.lock with @opencode/plugin 2.7.0
bun run verify       # dual typecheck (server+core / gui vs the hand-curated contract),
                     #   Biome, dependency-cruiser, Vitest, emit dist/gui/
bun run pack:check   # exports map + tarball invariants (must pass with ZERO script edits)
bun run fixtures:build
```

Expected: every gate passes with **zero** skipped or disabled checks, and without any
source edit. A failure here is contract drift (research §R2) — fix under FR-003 before
continuing. `grep '"@opencode/plugin"' package.json` → `"2.7.0"`; `grep '"version"'
package.json` → `0.9.0`; `grep '^version' src/gui/manifest/plugin.toml` → `0.9.0`.

## Upgrade path: options and lifecycle survive (US2, SC-003, FR-005–FR-007)

1. On a Desktop 2.7.0 profile, install the published **0.8.1** and configure
   `refreshIntervalSeconds` (any non-default value, e.g. `300`) in opencode.json(c).
2. Update to this repository's build: set the plugins entry in opencode.json(c) to
   `{ "package": "/absolute/path/to/opencode-limits-pill" }` (a local repository path is
   wired through the configuration entry — the pattern observed in spec 009 on 2.6.3), or
   use the published 0.9.0 once released. Restart.
3. Expected: the option is still in effect (cadence follows the configured value, not the
   180 s default) — no re-entering (FR-005); exactly **one** pill and one refresh schedule
   per window across several restarts/reloads (FR-006).
4. `bun run lifecycle:check /absolute/path/to/opencode-limits-pill`: `plugin add` →
   `update` → `remove` all succeed; after `remove` no pill, dialog, or background refresh
   remains (FR-007).

## Install against the repository (US1, SC-001, FR-001)

Point the global `opencode.json(c)` at this repository:

```jsonc
{ "plugins": [{ "package": "/absolute/path/to/opencode-limits-pill" }] }
```

Restart OpenCode Desktop 2.7.0. Expected: the plugin loads with **no** legacy-format or
contract warnings in the plugin console; a fresh install reaches a visible pill with data
within 2 minutes (SC-001).

## Scenario matrix (fixture-driven, US1/SC-004)

Run the spec 007 matrix unchanged (states, dialog, refresh control, scheduling, secrets)
— [specs/007 quickstart §Scenario matrix](../007-opencode-2.6.0-compat/quickstart.md) —
with the fixture plugin from `tests/fixtures/plugin` next to the real one. Expected:
**identical** behavior to the 0.8.1 release on every scenario (SC-004); a manual smoke
pass over the built-in provider catalog finds zero regressions. If a scenario cannot be
restored identically on 2.7.0, apply FR-008: pill in the explicit error state, dialog
openable with error details, host UI stable.

## Supported-platform statement (US3, SC-005, FR-012)

```bash
grep -n "2\.6\.\|2\.7\.\|0\.8\.\|current release\|Текущий релиз" README.md README.ru.md src/gui/README.md
```

Expected after the change: the current-release statement names exactly **OpenCode Desktop
2.7.0** via `@opencode/plugin@2.7.0` in all three files (and the stale "current release
(0.8.0)" wording is gone); the fallback mapping is present (Desktop 2.6.4–2.6.7 → 0.8.1
pinned; 2.6.3 → 0.7.0; 2.6.0–2.6.2 → 0.6.0; 2.5.1 → 0.5.0); no file still presents 2.6.4
as the current supported platform.

## Release sequence (FR-010, FR-011, SC-006; research §R8)

Run only after **all** sections above pass:

1. Stage and commit exactly the release files (pin, `bun.lock`, `README.md`,
   `README.ru.md`, `src/gui/README.md`, `src/gui/manifest/plugin.toml`, `package.json`)
   — nothing else; the uncommitted bug-workflow infrastructure must stay out. Commit
   message identifies the release (line model precedent: `feat: target OpenCode Desktop
   2.7.0 via @opencode/plugin 2.7.0 (0.9.0)`).
2. `git push origin main` — publishes the release commit **and** the prior local commit
   `cc3625f` (`limits-fresh-session-error` fix); `git status -sb` must end at
   `main...origin/main` with no ahead count.
3. `npm publish` (from the verified working tree; `bun run verify` immediately before it
   guarantees `dist/gui/` is current).
4. Registry verification:
   ```bash
   npm view opencode-limits-pill dist-tags.latest        # expect 0.9.0
   bun run lifecycle:check opencode-limits-pill@0.9.0    # add → update → remove on Desktop 2.7.0
   ```
5. Post-release grep (§ above) once more against the pushed state — the published
   description and the public repository history must agree (SC-006).

## Success criteria mapping

| Check | Covers |
|-------|--------|
| Setup guard | spec Assumptions (retarget rule) |
| Automated gates section | SC-002, FR-002, FR-009 |
| Upgrade path section | SC-003, FR-005, FR-006, FR-007 |
| Install + scenario matrix sections | SC-001, SC-004, FR-001, FR-008 |
| Statement section | SC-005, FR-012 |
| Release sequence section | FR-010, FR-011, SC-006 |
