# Contract: Host Compatibility & Package Manifest & Release (0.9.0)

Feature: `/specs/012-opencode-2.7.0-compat/spec.md` · Date: 2026-12-29

The contracts this feature changes are the **host compatibility contract** — which host
release this package line supports, and how users on other host releases are served — and
the **release contract** — how a published artifact relates to its verified source. All
other public contracts are unchanged and re-verified (listed below). Reference:
[data-model.md](../data-model.md), [research.md](../research.md).

## Host compatibility contract

**Supported**: OpenCode Desktop **2.7.0** via `@opencode/plugin@2.7.0` (Psychoscript
vendor contract 1.23, additive-only versus 1.22; manifest `contract = "1.21"` unchanged —
research §R1/§R4). This is the only host release this package version names as supported;
it is the release the validation gates and manual smoke are run against (FR-001, FR-012).

**Migration path (published in the statement, FR-012)**:

| User's host release | Plugin line to keep (pinned install) |
|---------------------|--------------------------------------|
| Desktop 2.7.0 | `opencode-limits-pill` **0.9.0** |
| Desktop 2.6.4 – 2.6.7 | published **0.8.1** (pinned) |
| Desktop 2.6.3 | published **0.7.0** (pinned) |
| Desktop 2.6.0 – 2.6.2 | published **0.6.0** (pinned) |
| Desktop 2.5.1 | **0.5.x** line (pinned) |

**Invariants**:

1. Exactly one supported host release per package line; the statement never names a
   range of host releases as supported — ranges appear only in the fallback mapping
   (spec 009 Clarification Q1, carried into FR-012).
2. A new supported host target ships as a new package line (minor bump), never as a
   patch of a line that older hosts rely on (research §R5) — patches must not displace
   users under `opencode2 plugin update`.
3. The statement matches the release actually tested (SC-005); a line must not claim a
   host release its gates did not run on — and must not carry stale version names
   (FR-012: the "current release (0.8.0)" leftover is corrected in the same change).
4. If a pill capability cannot be restored identically on a future host change, the
   degradation contract of the current surface applies unchanged: the pill shows its
   existing explicit error state, the dialog still opens with error details, the host UI
   stays stable (FR-008 — mapped onto the existing `failed` status rendering of the
   StatusRpc surface below; no new contract).

## Package manifest contract (package.json @ 0.9.0)

- `dependencies["@opencode/plugin"]` = `"2.7.0"` (exact pin; FR-002).
- `exports` unchanged: `.` → `./src/server/index.ts`, `./rpc` → `./src/rpc.ts`,
  `./gui-experimental` → `./dist/gui/plugin.toml` (`scripts/check-package.ts` enforces
  this — stays green with zero edits).
- `files` unchanged; `bun run pack:check` must pass untouched.
- `src/gui/manifest/plugin.toml`: `version = "0.9.0"` (parity enforced by
  `check-package.ts`); `contract = "1.21"` unchanged (research §R4).
- No new runtime or dev dependencies; `effect` remains transitive at 4.1.0 via the host
  package.

## Release contract (new; FR-010, FR-011, SC-006)

1. **Verification precedes publication.** The published artifact is `npm publish`ed only
   after every gate (`bun run verify`, `bun run pack:check`, `bun run lifecycle:check`,
   Desktop 2.7.0 smoke) passes on the release commit (research §R8). A failed gate blocks
   publication; FR-008 governs degraded-but-shipped capabilities, not skipped gates.
2. **One release commit, public before publication.** The release commit (pin, lockfile,
   docs, manifest version) lands on `main` and is pushed before `npm publish`, so the
   registry's `latest` always corresponds to source reachable from the public history
   (SC-006). The push necessarily publishes all prior local commits on `main` (currently
   the `limits-fresh-session-error` fix `cc3625f`) — that is FR-010, not collateral.
3. **Release commits are minimal.** Only release files are staged; unrelated uncommitted
   files (bug-workflow infrastructure under `.opencode/`, `.specify/extensions*`) must
   not enter the release commit (spec Edge Case 6).
4. **Registry state is verified after publication.** `npm view opencode-limits-pill
   dist-tags` must show `latest: 0.9.0`, and `bun run lifecycle:check
   opencode-limits-pill@0.9.0` must complete add → update → remove on Desktop 2.7.0
   (FR-011). A failed or partial publication is retried from the same release commit;
   `latest` must never be left naming a version that fails installation.

## Unchanged contracts (re-verified, not edited)

- **StatusRpc** (`src/rpc.ts`, `Rpc.define({ id: "opencode-limits-pill", … })`):
  methods `listProviders` / `fetchStatus`, output `status: loaded | failed |
  unsupported` — identical; typing re-exports from `@opencode/schema/rpc` and is
  re-checked by the dual typecheck (research §R2). Canonical description:
  [specs/007-opencode-2.6.0-compat/contracts/status-rpc.md](../../007-opencode-2.6.0-compat/contracts/status-rpc.md).
- **Plugin manifest** (`src/gui/manifest/plugin.toml`): Psychoscript window-half
  manifest, `contract = "1.21"` — unchanged; the vendor 1.23 delta is additive-only
  (research §R1/§R4).
- **GUI surface** (pill states, dialog, refresh control, per-window lifecycle):
  unchanged — spec 007 contracts
  ([plugin-manifest.md](../../007-opencode-2.6.0-compat/contracts/plugin-manifest.md),
  [gui-surface.md](../../007-opencode-2.6.0-compat/contracts/gui-surface.md)) remain the
  description of record; the Desktop 2.7.0 smoke re-validates them end-to-end.
- **Server half ports** (`Plugin`, `PluginOptions`, credential chain): unchanged;
  `Plugin`/`PluginOptions` typing re-exports from `@opencode/client`/`@opencode/schema`
  and is covered by the same typecheck gate.
