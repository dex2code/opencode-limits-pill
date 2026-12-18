# Data Model: Update to the Latest OpenCode Plugin Release (2.6.2)

Feature: `/specs/009-opencode-2.6.2-compat/spec.md` · Date: 2026-12-17

The feature introduces no runtime data. It changes two documentation/configuration
records, defined here because their consistency is what FR-009/SC-005 and the
Clarifications (2026-12-17) make acceptance-testable.

## Entity: Host compatibility record (the "supported platform statement")

The user-facing record of which host release this plugin version was verified against
(spec Key Entities). It exists as prose in the published docs — no store, no runtime
artifact.

**Attributes**:

| Attribute | Value for this release | Constraint |
|-----------|------------------------|------------|
| Verified host release | `2.6.3` | Exactly one release named as supported (FR-009, Clarifications Q1 + 2026-12-18 retarget) |
| Host GUI contract | `1.21` (Psychoscript) | Must equal the contract the window half compiles against |
| Host-contract package pin | `@opencode/plugin@2.6.3`, exact (no range) | Must be the pin verified by the gates |
| Package version | `0.7.0` | Distinct published line per supported host target (research §R5) |
| Fallback mapping | Desktop 2.6.0–2.6.2 → published **0.6.0** (pinned); Desktop 2.5.1 → **0.5.x** (pinned) | Every mapped line must be a published release; mapping must match the actual release policy |
| Locations | `README.md` (statement + requirements line + release-notes entry), `README.ru.md` (same two), `src/gui/README.md` (first line) | All locations must state the same values; no stale `2.6.0`-as-current statement may survive |

**Validation rules** (from requirements):

- The statement names exactly the host release the smoke was run on; no other release is
  named as supported (FR-009, SC-005, Clarifications Q1).
- For every host release a user might run, the statement names the pinned plugin line
  that serves it (FR-009, Edge Case 3).
- All locations are updated in the same change as the pin (Constitution IV; FR-009).

**Relationships**: must agree with the host dependency pin (below) — the pinned SDK
version and the named host release are one verified pair.

## Entity: Host dependency pin

The plugin's compile-time host contract source in `package.json`.

**Attributes**:

| Attribute | Value |
|-----------|-------|
| `dependencies["@opencode/plugin"]` | `"2.6.3"` — exact pin, no `^`/`~` (project convention since spec 001) |
| `version` | `0.7.0` |
| Transitive `effect` | `4.1.0` (unchanged; owned by the host package) |

**Validation rules**: the pin is exact; `bun.lock` is regenerated in the same change; all
gates (`verify`, `pack:check`) pass with the pin (FR-002, FR-010).

**State transitions**: none — both entities are replaced whole; the feature has no
lifecycle of its own. The plugin's own runtime state (one pill, one refresh schedule per
window; options preserved across update) is unchanged and remains governed by the spec 007
contracts.
