# Research: Upgrade to the Latest OpenCode Host Contract and Release It (2.7.0)

Feature: `/specs/012-opencode-2.7.0-compat/spec.md` · Date: 2026-12-29

All unknowns from the plan workflow are resolved below. Primary sources: npm registry
tarballs of `@opencode/plugin@2.6.4` and `@opencode/plugin@2.7.0` (downloaded and diffed
2026-12-29), the npm registry metadata (versions, dist-tags, publish timestamps), the
host's GitHub releases (`anomalyco/opencode`, v2.7.0 published 2026-12-29), the local
repository state (main ahead of origin by the `limits-fresh-session-error` fix commit),
and the local Desktop installation (opencode2 v2.6.6).

## R1: What actually changed between 2.6.4 and 2.7.0

**Decision**: treat 2.6.4 → 2.7.0 as an additive-only contract update; plan no code
adaptation, gate-decide any drift.

**Rationale**: full recursive diff of the extracted npm tarballs (`diff -rq`) shows
exactly 11 changed files, none breaking for this plugin:

- `package.json`: the package's own `version` and the sibling pins `@opencode/ai`,
  `@opencode/client`, `@opencode/protocol`, `@opencode/schema`, `@opencode/util`, and
  peer/dev `@opencode/theme` move 2.6.4 → 2.7.0 in lockstep; `effect` stays `4.1.0`;
  the `exports` map is unchanged.
- `gui-experimental/opencode.d.ts`: the Psychoscript ambient contract moves
  1.22 → **1.23** with **additive-only** deltas — `Audio` gains `rate`,
  `AudioPosition`, `Position()`, `Seek(seconds)`, `SetRate(rate)`; `Video` gains
  `SetRate(video, rate)`; `Composer.IsEmpty()`'s docstring is refined (active-draft
  semantics; same signature). The only removed lines in the whole diff are the old
  contract header and the old `IsEmpty` docstring — no API removals, no signature
  changes (verified by grepping the unified diff for `-` lines).
- `gui-experimental/plugin.schema.json`: only the title's contract number changes
  (1.22 → 1.23).
- `dist/host.d.ts`: docstring refinement only (contract `2.x` native TUI manifests are
  excluded from the `gui` entrypoint description).
- `dist/promise/adapter.d.ts`: `import type { Scope }` → `import { Scope }` — a
  host-internal import-style change in a module this plugin does not import (§R2).
- `dist/source.{js,d.ts,node.js,bun.js}`: host-internal module-watcher machinery
  (symlink-aware tracking/digests, new exports `realSourcePath`/`realSourceURL`) —
  not consumed by the plugin.

Corroboration: the host v2.7.0 release notes (GitHub API, fetched 2026-12-29) highlight
Code Mode API access, webfetch replacement, subagent/background-job sync, and Desktop
markdown-table rendering — no plugin-API or Psychoscript breaking entries (§R6).

**Alternatives considered**: planning adaptations preemptively — rejected: nothing in the
delta touches an imported surface; speculative edits would violate YAGNI and risk
regression. Treating the version as metadata-only (as in spec 009) — rejected: the
payload is *not* byte-identical this time, so the claim must be "additive-only for the
consumed surface", verified gate-by-gate (§R2) and by the live smoke (§R3).

## R2: Type-drift risk from the bumped package and its siblings

**Decision**: after `bun install` on the new pin, run the full dual typecheck and all
gates; treat any new error as FR-003 adaptation work. No pre-emptive code changes.

**Rationale**: the symbols the plugin imports are re-exports from the bumped siblings, so
a drift channel formally exists:

- `dist/rpc.d.ts` re-exports `Rpc` from `@opencode/schema/rpc` — `src/rpc.ts`'s typing
  flows from `@opencode/schema@2.7.0`.
- The root `.` export (`Plugin`, `PluginOptions`) imports types from
  `@opencode/client` and `@opencode/schema`.
- The GUI half compiles against the hand-curated ambient surface in
  `src/gui/contract.d.ts` (subset of the vendor contract, manifest `contract = "1.21"`);
  both tsconfigs set `skipLibCheck: true`, so the vendor `1.23` declarations cannot fail
  the build directly — only our own code's use of imported types can fail, and additive
  vendor changes cannot alter existing declarations we mirror.

The `tsc --noEmit` pass on both configs plus the existing Vitest suites (including the
RPC-literal drift guard) close this channel; a failure is scoped by the compiler, not
guessed.

**Alternatives considered**: pinning the siblings directly in the plugin — rejected: the
host package owns its sibling pins; duplicating them would fight the host's resolution
and violate the constitution's minimal-dependency rule. Analysis-only without install —
rejected: it would not exercise the actual resolution the build uses.

## R3: Runtime consumption model — why the smoke, not the lockfile, is the runtime gate

**Decision**: verify runtime behavior on a live OpenCode Desktop **2.7.0** (quickstart),
not against the local `node_modules` tree.

**Rationale**: at runtime the host provides the plugin library itself: the server
(Promise) half receives the host's plugin context, and the window half gets it via
`require("@opencode/plugin")` from the host VM (`src/gui/contract.d.ts`). The npm
dependency exists for compile-time types and local fixtures; `bun.lock` does not decide
what executes inside Desktop 2.7.0. The local machine runs Desktop **2.6.6** (installed
2026-12-20), so the app must be updated to 2.7.0 before the smoke; the update step is a
quickstart prerequisite, not a code change.

**Alternatives considered**: fixture-only verification — rejected for runtime claims
(kept for the state matrix, as in spec 007); installing the *published* release only —
rejected for this feature: the release under test is the local 0.9.0 build installed from
the repository before publication (quickstart §Release sequence).

## R4: GUI contract version — vendor 1.23, declared manifest contract stays 1.21

**Decision**: keep `contract = "1.21"` in `src/gui/manifest/plugin.toml` and the current
`tsconfig.gui.json` ambient mapping unchanged.

**Rationale**: the manifest's `contract` declares the *minimum* contract the window half
needs, and the plugin adopts none of the 1.23 additions. Precedent is established in this
line: the 0.8.x releases already ran a `contract = "1.21"` manifest against the vendor
1.22 contract of `@opencode/plugin@2.6.4` — and the currently installed 0.8.1 loads fine
on Desktop 2.6.6 (`opencode2 plugin list`, verified 2026-12-29). Widening the declared
contract without adopting new APIs would only shrink the range of hosts that can load the
plugin. `src/gui/README.md`'s "vendor contract (1.21) surface mirrored in `contract.d.ts`"
stays accurate: it describes our hand-curated surface, which mirrors the contract
generation the window half is written against.

**Alternatives considered**: bumping the manifest to 1.23 and re-auditing the GUI surface
— rejected: there is no adopted delta to audit; the declared-minimum model is the
documented behavior (Server.RpcAsync privilege comment in the manifest cites contract
1.20 the same way); the Desktop 2.7.0 smoke re-validates the rendered pill/dialog
end-to-end anyway.

## R5: Plugin release version — 0.9.0

**Decision**: bump the package version 0.8.1 → **0.9.0** in the same change.

**Rationale**: the project's line model ties each published plugin line to exactly one
supported host target (0.5.x ↔ Desktop 2.5.1, 0.6.0 ↔ 2.6.0–2.6.2, 0.7.0 ↔ 2.6.3,
0.8.x ↔ 2.6.4); every host-target change so far shipped as a minor bump (0.5.0 → 0.6.0 →
0.7.0 → 0.8.0), with 0.8.1 as the only docs-only patch. A release whose
supported-platform statement names a new host target must be a distinct line users can
pin, leaving the previous line untouched as the fallback for older hosts — which is the
pinned-fallback model the spec carries over from spec 009's clarifications.

**Alternatives considered**: 0.8.2 — rejected: a patch release supersedes 0.8.1 under
`opencode2 plugin update`, silently moving Desktop ≤ 2.6.7 users off their fallback line
and breaking FR-012's migration path. No bump — rejected: SC-005 requires the published
description to match the tested target; a re-published 0.8.1 cannot name 2.7.0 without
displacing its own users.

## R6: Changelog corroboration (available this time)

**Decision**: use the GitHub release notes as corroboration only; the tarball diff (§R1)
remains the primary source for contract impact.

**Rationale**: unlike the spec 009 era (changelog unreachable, recorded as §R6 there), the
v2.7.0 release notes were fetched from the GitHub API on 2026-12-29. The highlights list
no plugin-API or Psychoscript contract changes, consistent with the additive-only §R1
finding. Host-app behavior changes (Code Mode, markdown rendering) are covered by the
mandatory Desktop 2.7.0 smoke (§R3): if the host changed behavior the payload cannot
express, the smoke fails and FR-008 (explicit error state) applies.

**Alternatives considered**: blocking planning on a full changelog audit — rejected: the
plugin-relevant surface is fully determined by the tarball diff plus the smoke.

## R7: Supported-platform statement — locations and required content

**Decision**: update exactly these places, keeping one canonical wording (post-spec-011
README surface; no release-notes section exists anymore):

- `README.md` lines 36–41: "The current release (0.8.0) works on **OpenCode Desktop
  2.6.4** …" + fallback bullet list → new statement for **0.9.0 on Desktop 2.7.0** (via
  `@opencode/plugin@2.7.0`), fixing the stale "0.8.0" version name while touching the
  block (FR-012 accuracy), and a fallback matrix that gains the 2.6.5–2.6.7 range:
  Desktop 2.6.4–2.6.7 → published **0.8.1** (pinned); 2.6.3 → **0.7.0**; 2.6.0–2.6.2 →
  **0.6.0**; 2.5.1 → **0.5.0**.
- `README.ru.md` lines 37–42: the same block in Russian (currently "Текущий релиз
  (0.8.0)…", same staleness).
- `src/gui/README.md` line 3: "The desktop interface half for OpenCode Desktop 2.6.4" →
  2.7.0.
- `src/gui/manifest/plugin.toml`: `version = "0.9.0"` (`scripts/check-package.ts`
  enforces manifest version == package version).

**Rationale**: these are all occurrences of the current "2.6.4"-as-current statement
found by grep in user-facing docs; FR-012/SC-005 require the statement to name exactly
one verified host release (2.7.0) plus the pinned fallback mapping. The 2.6.5–2.6.7
Desktop releases (published 2026-12-19/20/22) postdate the last README rewrite and are
currently unaddressed; grouping them onto the 0.8.1 line follows the established range
mapping precedent ("Desktop 2.6.0–2.6.2 → 0.6.0" names one verified release serving a
range). Canonical wording: verified against **OpenCode Desktop 2.7.0** via
`@opencode/plugin@2.7.0` (manifest Psychoscript contract 1.21; vendor contract 1.23).

**Alternatives considered**: also updating historical release paragraphs — none exist in
the post-011 READMEs; nothing else to preserve.

## R8: Release mechanics — commit, push, publish (new versus spec 009)

**Decision**: deliver the release in one sequence: gates → release commit on `main` →
`git push origin main` → `npm publish` → registry verification. No release scripts are
added.

**Rationale**: verified repository state on 2026-12-29:

- `main` is ahead of `origin/main` by exactly one commit — `cc3625f` (the
  `limits-fresh-session-error` fix, already fully verified in
  `.specify/bugs/limits-fresh-session-error/test.md`). Pushing publishes it together with
  the release commit; this is required by FR-010 ("all previously completed-but-unpushed
  work") and is the normal semantics of pushing a branch.
- The working tree additionally contains intentionally uncommitted bug-workflow
  infrastructure (`.opencode/commands/speckit.bug.*`, `.specify/extensions*`); the
  release commit stages only release files (spec Edge Case 6). The bug-artifact files
  under `.specify/bugs/` are already committed.
- `dist/` is gitignored; the published tarball therefore requires a fresh `bun run
  build` (part of `bun run verify`) immediately before `npm publish`, and `bun run
  pack:check` validates the tarball invariants (exports map, manifest version parity,
  no legacy bundle) beforehand.
- Publishing uses the maintainer's npm credentials for `opencode-limits-pill` (the
  account that published 0.8.1 on 2026-12-18); interactive 2FA/OTP is expected.
- Post-publish verification: `npm view opencode-limits-pill dist-tags` shows
  `latest: 0.9.0`; `bun run lifecycle:check opencode-limits-pill@0.9.0` exercises
  add/update/remove against the registry artifact on Desktop 2.7.0. SC-006's
  traceability holds because the published version is built from the working tree at the
  release commit, which `git push` has just made public.
- Setup guard (spec Assumption, spec 009 §R8 precedent): re-check `npm view
  @opencode/plugin dist-tags.latest` when implementation starts; if `latest` moved
  beyond 2.7.0, re-run the §R1 method on the new pair and retarget the statement to the
  Desktop release actually verified — approved by the user if it fires.

**Alternatives considered**: a separate release/CI pipeline — rejected: the project has
no release automation today; adding it now would be speculative scope (YAGNI) and is not
requested. Publishing before the Desktop smoke — rejected: FR-011 requires the published
artifact to be the verified artifact; publishing unverified bits would break invariant 3
of the platform-compat contract.
