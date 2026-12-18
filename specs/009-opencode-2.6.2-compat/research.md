# Research: Update to the Latest OpenCode Plugin Release (2.6.2)

Feature: `/specs/009-opencode-2.6.2-compat/spec.md` · Date: 2026-12-17

All NEEDS CLARIFICATION items from the plan workflow are resolved below. Primary sources:
npm registry tarballs of `@opencode/plugin@2.6.0`, `@opencode/plugin@2.6.1`,
`@opencode/plugin@2.6.2` (downloaded and diffed 2026-12-17), the plugin repository state
at `@opencode/plugin@2.6.0` (spec 007 outcome), and the host changelog for 2.6.1
([opencode.ai/changelog/v2.6.1](https://opencode.ai/changelog/v2.6.1)).

## R1: What actually changed between 2.6.0 and 2.6.2

**Decision**: treat 2.6.0 → 2.6.2 as a metadata-only bump; plan no code adaptation.

**Rationale**: full recursive diff of the extracted npm tarballs shows that between
2.6.0 → 2.6.1 and 2.6.1 → 2.6.2 **only `package.json` changed**: the package's own
`version` and the exact pins of the sibling packages `@opencode/ai`, `@opencode/client`,
`@opencode/protocol`, `@opencode/schema`, `@opencode/util`, `@opencode/theme`
(each 2.6.0 → 2.6.1 → 2.6.2). The entire shipped payload — all `dist/**` `.d.ts`/`.js`
files and the whole `gui-experimental/**` directory (Psychoscript GUI contract 1.21,
`plugin.schema.json`, shipped `tsconfig.json`) — is **byte-identical** across the three
versions (`diff -rq` clean). `effect` remains `4.1.0` (its pin line never changed).
Corroboration: the 2.6.1 changelog lists only desktop fixes (Web UI, WSL, input,
rendering) with no plugin-API entries, and `README.md` already records field experience:
"host 2.6.1 (auto-updated from 2.6.0; contract 1.21 unchanged)".

**Alternatives considered**: waiting for a written 2.6.2 changelog before planning —
rejected: the changelog is unreachable from this network (§R6), and the tarball diff is a
stronger primary source for *contract* impact than release notes; the remaining unknown
(host-app runtime behavior on 2.6.2) is covered by the live smoke, not by notes.

## R2: Type-drift risk from the bumped sibling packages

**Decision**: after `bun install` on the new pin, run the full dual typecheck and all
gates; treat any new error as FR-003 adaptation work. No pre-emptive code changes.

**Rationale**: the symbols the plugin imports are re-exports from the bumped siblings, so
a drift channel formally exists even though the plugin package payload is identical:

- `dist/rpc.d.ts` is `export { Rpc } from "@opencode/schema/rpc"` — `src/rpc.ts`'s
  `Rpc.define` typing flows from `@opencode/schema@2.6.2`.
- `dist/promise/plugin.d.ts` (the root `.` export that provides `Plugin` and
  `PluginOptions`) imports types from `@opencode/client`, `@opencode/client/promise/api`,
  and `@opencode/schema/location`.
- The GUI half is immune: its types come from `gui-experimental/**`, which is identical
  (§R4).

The `tsc --noEmit` pass on both configs plus the existing Vitest suites (including the
RPC-literal drift guard) close this channel; if `@opencode/schema@2.6.2` or
`@opencode/client@2.6.2` had changed these surfaces, typecheck fails and the fix is scoped
by the compiler, not guessed.

**Alternatives considered**: pinning the siblings directly in the plugin to 2.6.0 —
rejected: the host package owns its sibling pins; duplicating them would fight the host's
resolution and violate the constitution's minimal-dependency rule. Analysis-only, no
install — rejected: it would not exercise the actual resolution the build uses.

## R3: Runtime consumption model — why the smoke, not the lockfile, is the runtime gate

**Decision**: verify runtime behavior on a live OpenCode Desktop 2.6.2 (quickstart), not
against the local `node_modules` tree.

**Rationale**: at runtime the host provides the plugin library itself: the server
(Promise) half receives the host's plugin context, and the window half gets it via
`require("@opencode/plugin")` from the host VM (`src/gui/contract.d.ts`). The npm
dependency exists for compile-time types and local fixtures; `bun.lock` does not decide
what executes inside Desktop 2.6.2. Consequently, host-side changes that do not touch the
package payload (if any) can only be caught on the real host.

**Alternatives considered**: fixture-only verification — rejected for runtime claims
(kept for the state matrix, as in spec 007); installing the *published* 2.6.2-based
release only — rejected for this feature: the release under test is the local 0.7.0 build
installed from the repository (quickstart §Install).

## R4: GUI contract version (Psychoscript 1.21)

**Decision**: keep `contract = "1.21"` in `src/gui/manifest/plugin.toml` and the current
`tsconfig.gui.json` ambient mapping unchanged.

**Rationale**: `gui-experimental/opencode.d.ts`, `types/plugin.d.ts`, `types/ui.d.ts`,
and `plugin.schema.json` are byte-identical across 2.6.0–2.6.2, so the window half
compiles against exactly the contract it was verified against in spec 007. Field note in
`README.md` (2.6.1 observed, contract 1.21 unchanged) is consistent.

**Alternatives considered**: re-auditing the GUI surface for 2.6.2 — unnecessary: there
is no delta to audit; the Desktop 2.6.2 smoke re-validates the rendered pill/dialog
end-to-end anyway.

## R5: Plugin release version — 0.7.0

**Decision**: bump the package version 0.6.0 → 0.7.0 in the same change.

**Rationale**: the project's line model ties each published plugin line to exactly one
supported host target (0.5.x ↔ Desktop 2.5.1, 0.6.0 ↔ Desktop 2.6.0; spec 007 set this
precedent by bumping 0.5.0 → 0.6.0 on a host-target change). A release whose
supported-platform statement names a new host target must be a distinct line that users
can pin, leaving the previous line untouched as the fallback for older hosts — which is
exactly the pinned-fallback model the spec clarified (Q1: 0.6.0 for Desktop ≤ 2.6.1).

**Alternatives considered**: 0.6.1 — rejected: a patch release supersedes 0.6.0 under
`opencode2 plugin update`, silently moving Desktop ≤ 2.6.1 users off their fallback line
and breaking FR-009's migration path. No bump — rejected: SC-005 requires the published
description to match the tested target; a re-published 0.6.0 cannot name 2.6.2 without
displacing its own users.

## R6: Changelog 2.6.2 unavailability and compensating evidence

**Decision**: proceed without the written 2.6.2 changelog; record the gap here.

**Rationale**: `opencode.ai/changelog/v2.6.2` could not be fetched (markdown fetcher
fails; direct/proxied `curl` receives the SPA shell, and the GitHub releases page is
unreachable from this network). The changelog would describe the *host app's* changes;
for *plugin contract* impact the tarball diff (§R1) is the stronger primary source and it
shows no delta. Residual host-app risk is covered by the mandatory Desktop 2.6.2 smoke
(§R3): if the host changed behavior the payload cannot express, the smoke fails and FR-008
(error state) applies.

**Alternatives considered**: blocking planning on changelog access — rejected: it would
exchange a verifiable primary source for an unavailable secondary one.

## R7: Supported-platform statement — locations and required content

**Decision**: update exactly these places, keeping one canonical wording:

- `README.md` "Supported platform" sentence (currently "OpenCode Desktop 2.6.0 … via
  `@opencode/plugin@2.6.0`", near line 310) and the manual-checks requirements line
  ("OpenCode Desktop 2.6.0", near line 396), plus a 0.7.0 release-notes entry in the
  feature log (the 007 entry near line 436 is the pattern).
- `README.ru.md` — the same two locations in Russian (near lines 317 and 404).
- `src/gui/README.md` first line ("OpenCode Desktop 2.6.0", near line 3).

**Rationale**: these are all occurrences of the current "2.6.0" statement found by grep
in user-facing docs; FR-009/SC-005 require the statement to name exactly one verified
host release (2.6.2) plus the pinned fallback mapping. Canonical wording: verified
against **OpenCode Desktop 2.6.2** via `@opencode/plugin@2.6.2` (Psychoscript GUI
contract 1.21); earlier Desktop 2.6.x → keep the published **0.6.0** (pinned); Desktop
2.5.1 → the **0.5.x** line (pinned).

**Alternatives considered**: also rewriting the historical release-notes paragraphs —
rejected: they describe past releases and must stay as written; only the current-release
statement and the requirements line change, plus a new notes entry.

## R8: Retarget to 2.6.3 during implementation (T001 guard fired)

**Decision**: target `@opencode/plugin` / OpenCode Desktop **2.6.3** (npm `latest` on
2026-12-18); the fallback mapping widens to Desktop 2.6.0–2.6.2 → published 0.6.0
(pinned), Desktop 2.5.1 → 0.5.x (pinned). Approved by the user after the guard fired.

**Rationale**: the T001 setup guard caught `latest` moving 2.6.2 → 2.6.3 before any
work started. The §R1 method was re-run on 2026-12-18: the full recursive tarball diff
of 2.6.2 → 2.6.3 again shows **only `package.json`** changing — the package's own
version and the sibling pins (`@opencode/ai`, `@opencode/client`, `@opencode/protocol`,
`@opencode/schema`, `@opencode/util`, `@opencode/theme` → 2.6.3); the entire payload
(`dist/**`, `gui-experimental/**`) is byte-identical, `effect` stays 4.1.0. The
implementation-confirmed outcome matches §R1's prediction exactly: all gates green with
zero `src/**` edits. The user confirmed the local CLI was updated to 2.6.3 and approved
implementation without restrictions.

**Alternatives considered**: staying on 2.6.2 — rejected: the statement would not name
the latest release on release day (SC-005), forcing a redundant follow-up upgrade with
identical content. Blocking on a written 2.6.3 changelog — rejected for the same §R6
reasons (tarball diff remains the stronger contract-level source).
