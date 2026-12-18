# Contract: Host Compatibility & Package Manifest (0.7.0)

Feature: `/specs/009-opencode-2.6.2-compat/spec.md` · Date: 2026-12-17

The one contract this feature changes is the **host compatibility contract** — which host
release this package line supports, and how users on other host releases are served. All
other public contracts are unchanged and re-verified (listed below). Reference:
[data-model.md](../data-model.md), [research.md](../research.md).

## Host compatibility contract

**Supported**: OpenCode Desktop **2.6.3** via `@opencode/plugin@2.6.3` (Psychoscript GUI
contract 1.21). This is the only host release this package version names as supported;
it is the release the validation gates and manual smoke are run against (FR-001, FR-009).

**Migration path (published in the statement, FR-009)**:

| User's host release | Plugin line to keep (pinned install) |
|---------------------|--------------------------------------|
| Desktop 2.6.3 | `opencode-limits-pill` **0.7.0** |
| Desktop 2.6.0 – 2.6.2 | published **0.6.0** (pinned) |
| Desktop 2.5.1 | **0.5.x** line (pinned) |

**Invariants**:

1. Exactly one supported host release per package line; the statement never names a
   range of host releases as supported (Clarifications Q1).
2. A new supported host target ships as a new package line (minor bump), never as a
   patch of a line that older hosts rely on (research §R5) — patches must not displace
   users under `opencode2 plugin update`.
3. The statement matches the release actually tested (SC-005); a line must not claim a
   host release its gates did not run on.
4. If a pill capability cannot be restored identically on a future host change, the
   degradation contract of the current surface applies unchanged: the pill shows its
   existing explicit error state, the dialog still opens with error details, the host UI
   stays stable (FR-008, Clarifications Q2 — mapped onto the existing `failed` status
   rendering of the StatusRpc surface below; no new contract).

## Package manifest contract (package.json @ 0.7.0)

- `dependencies["@opencode/plugin"]` = `"2.6.3"` (exact pin; FR-002).
- `exports` unchanged: `.` → `./src/server/index.ts`, `./rpc` → `./src/rpc.ts`,
  `./gui-experimental` → `./dist/gui/plugin.toml` (`scripts/check-package.ts` enforces
  this — stays green with zero edits).
- `files` unchanged; `bun run pack:check` must pass untouched.
- No new runtime or dev dependencies; `effect` remains transitive at 4.1.0 via the host
  package.

## Unchanged contracts (re-verified, not edited)

- **StatusRpc** (`src/rpc.ts`, `Rpc.define({ id: "opencode-limits-pill", … })`):
  methods `listProviders` / `fetchStatus`, output `status: loaded | failed |
  unsupported` — identical; typing re-exports from `@opencode/schema/rpc` and is
  re-checked by the dual typecheck (research §R2). Canonical description:
  [specs/007-opencode-2.6.0-compat/contracts/status-rpc.md](../../007-opencode-2.6.0-compat/contracts/status-rpc.md).
- **Plugin manifest** (`src/gui/manifest/plugin.toml`): Psychoscript window-half
  manifest, `contract = "1.21"` — unchanged; the `gui-experimental/**` contract files
  are byte-identical across 2.6.0–2.6.2 (research §R1/§R4).
- **GUI surface** (pill states, dialog, refresh control, per-window lifecycle):
  unchanged — spec 007 contracts
  ([plugin-manifest.md](../../007-opencode-2.6.0-compat/contracts/plugin-manifest.md),
  [gui-surface.md](../../007-opencode-2.6.0-compat/contracts/gui-surface.md)) remain the
  description of record; the Desktop 2.6.2 smoke re-validates them end-to-end.
- **Server half ports** (`Plugin`, `PluginOptions`, credential chain): unchanged;
  `Plugin`/`PluginOptions` typing re-exports from `@opencode/client`/`@opencode/schema`
  and is covered by the same typecheck gate.
