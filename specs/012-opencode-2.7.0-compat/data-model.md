# Data Model: Upgrade to the Latest OpenCode Host Contract and Release It (2.7.0)

Feature: `/specs/012-opencode-2.7.0-compat/spec.md` · Date: 2026-12-29

The feature introduces no runtime data. It changes two documentation/configuration
records and adds one release record, defined here because their consistency is what
FR-009/FR-012/SC-005/SC-006 make acceptance-testable.

## Entity: Host compatibility record (the "supported platform statement")

The user-facing record of which host release this plugin version was verified against
(spec Key Entities). It exists as prose in the published docs — no store, no runtime
artifact.

**Attributes**:

| Attribute | Value for this release | Constraint |
|-----------|------------------------|------------|
| Verified host release | `2.7.0` | Exactly one release named as supported (FR-012, SC-005) |
| Host GUI contract (declared) | `1.21` (Psychoscript manifest) | Must equal the minimum contract the window half needs; unchanged by design (research §R4) |
| Host GUI contract (vendor) | `1.23` (additive-only delta, §R1) | Informational; must not require manifest or surface changes |
| Host-contract package pin | `@opencode/plugin@2.7.0`, exact (no range) | Must be the pin verified by the gates |
| Package version | `0.9.0` | Distinct published line per supported host target (research §R5) |
| Fallback mapping | Desktop 2.6.4–2.6.7 → published **0.8.1** (pinned); Desktop 2.6.3 → **0.7.0**; Desktop 2.6.0–2.6.2 → **0.6.0**; Desktop 2.5.1 → **0.5.0** | Every mapped line must be a published release; mapping must follow the range-grouping precedent (research §R7) |
| Locations | `README.md` (statement block, lines 36–41), `README.ru.md` (same block, lines 37–42), `src/gui/README.md` (line 3), `src/gui/manifest/plugin.toml` (version) | All locations must state the same values; no stale version claim may survive — including the existing "current release (0.8.0)" wording (FR-012) |

**Validation rules** (from requirements):

- The statement names exactly the host release the smoke was run on; no other release is
  named as supported (FR-012, SC-005).
- For every host release a user might run, the statement names the pinned plugin line
  that serves it (FR-012, spec Edge Case 3).
- All locations are updated in the same change as the pin (Constitution IV; FR-012).

**Relationships**: must agree with the host dependency pin (below) — the pinned SDK
version and the named host release are one verified pair — and with the release record
(below) — the published version and the verified build are one artifact.

## Entity: Host dependency pin

The plugin's compile-time host contract source in `package.json`.

**Attributes**:

| Attribute | Value |
|-----------|-------|
| `dependencies["@opencode/plugin"]` | `"2.7.0"` — exact pin, no `^`/`~` (project convention since spec 001) |
| `version` | `0.9.0` |
| Transitive `effect` | `4.1.0` (unchanged; owned by the host package) |
| Sibling pins (inside the host package) | `@opencode/{ai,client,protocol,schema,util,theme}` → `2.7.0` (owned by the host, lockstep) |

**Validation rules**: the pin is exact; `bun.lock` is regenerated in the same change; all
gates (`verify`, `pack:check`) pass with the pin (FR-002, FR-009).

## Entity: Release record

The traceability correspondence between the published artifact and its verified source
(spec Key Entities; new versus spec 009 — FR-010/FR-011/SC-006 make it acceptance-testable).

**Attributes**:

| Attribute | Value for this release | Constraint |
|-----------|------------------------|------------|
| Release commit | the commit that carries the pin bump, lockfile, docs, and manifest version | Committed on `main`; must contain only release files — bug-workflow infrastructure stays uncommitted (spec Edge Case 6) |
| Pushed state | `origin/main` tip = release commit | Push publishes all prior local commits, including `cc3625f` (`limits-fresh-session-error` fix) (FR-010) |
| Published version | `0.9.0` on the npm registry, `latest` pointing at it | Built from the working tree at the release commit — same bytes that passed the gates (FR-011) |
| Registry verification | `npm view opencode-limits-pill dist-tags` → `latest: 0.9.0`; `lifecycle:check opencode-limits-pill@0.9.0` passes on Desktop 2.7.0 | Proves the published artifact installs and loads (FR-011, SC-006) |

**Validation rules**:

- The published artifact is built only after all gates pass on the release commit
  (research §R8 invariant: publish never precedes verification).
- `latest` never points at a version whose source is absent from the public repository
  history (SC-006).

**State transitions**: none for the compatibility records — both are replaced whole. The
release record is append-only by publication: once `latest` names `0.9.0`, the release
commit must remain reachable from `main`'s public history. The plugin's own runtime state
(one pill, one refresh schedule per window; options preserved across update) is unchanged
and remains governed by the spec 007 contracts.
