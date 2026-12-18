# Data Model: Rewrite README for Users

**Feature**: 011-rewrite-readme | **Date**: 2026-12-18 | **Spec**: [spec.md](./spec.md)

Documentation feature — the "entities" are the artifacts the rewrite produces and the
constraints they must satisfy. No runtime data, no state transitions (documents are
static; the only transition is current → rewritten).

## Entity: Document

One of the two rewritten files.

| Attribute | Value |
|---|---|
| Path | `README.md` (English), `README.ru.md` (Russian mirror) |
| Audience | OpenCode Desktop user installing/configuring the plugin (not a plugin developer) |
| Sections | The canonical 9-section list from [contracts/readme-structure.md](./contracts/readme-structure.md), in order |
| Line metric | `wc -l`: >60% reduction from ~505 (README.md) / ~461 (README.ru.md); target ≤200 |
| Preserved elements | Language switcher line; MIT license line (FR-010) |

Relationships: contains exactly the Sections defined by the contract; README.ru.md
implements the same contract as README.md (FR-007).

## Entity: Section

| Attribute | Rule |
|---|---|
| id, order | Frozen by the contract (9 sections; no additions without a contract change) |
| allowed content | Per-section content rules in the contract (FR-004) |
| forbidden content | The maintainer-only list (FR-005): validation rules, credential chains, failure-code tables, architecture/dependency rules, package export maps, local-testing/fixture instructions, dev scripts/test layout, verification-state log |
| size | Advisory per-section guidance in the contract; the binding metric is document-level (§R5) |

## Entity: PlatformStatement

The install-section claim about host compatibility.

| Field | Value |
|---|---|
| Current release | `opencode-limits-pill` **0.8.0** (npm `latest`) |
| Host dependency pin | `@opencode/plugin` **2.6.4** |
| Named host release | **OpenCode Desktop 2.6.4** — exactly one (FR-003) |
| Mapping entry | Desktop 2.6.3 → 0.7.0, command `opencode2 plugin add opencode-limits-pill@0.7.0` |
| Mapping entry | Desktop 2.6.0–2.6.2 → 0.6.0, command `opencode2 plugin add opencode-limits-pill@0.6.0` |
| Mapping entry | Desktop 2.5.1 → 0.5.x (published 0.5.0), command `opencode2 plugin add opencode-limits-pill@0.5.0` |

Validation rules (FR-001–FR-003): every field traces to the npm registry output recorded
in [research.md §R1](./research.md); no other host release is named as "supported".

## Entity: ProvidersTableRow

One row of the supported-providers summary table — 4 rows (FR-004; clarification Q1's
per-provider blocks superseded by the maintainer's table decision on 2026-12-18).

| Field | Rule |
|---|---|
| Provider name | User-facing name: DeepSeek; Z.AI Coding Plan; Moonshot AI; Moonshot AI (China). Provider IDs are developer identifiers — not shown |
| Billing | One phrase: what kind of balance/subscription the provider is |
| Pill example | Exactly one concrete pill-text example per row, verbatim product string (e.g. `5h usage: 4%`) |
| Dialog summary | One or two sentences on what the details dialog shows |
| Rendered full examples | Forbidden (superseded clarification Q1 kept this part): no multi-line `USD / Total balance: …` render blocks |

## Entity: PillStatesList

The five states in user language.

| State | User-language meaning |
|---|---|
| Hidden | Active model's provider is not supported — no pill, no requests |
| Retrieving | First data fetch in progress |
| Loaded | Values shown; click opens the details dialog |
| Failed | `Failed to get data!`; click opens the error dialog |
| Stale | Last successful values kept; dialog adds the failure reason and last successful update time |

## Entity: FactRecord

Traceability ledger backing FR-008.

| Attribute | Rule |
|---|---|
| Claim | A factual statement appearing in either README |
| Source | npm registry output (research §R1), existing code, module READMEs, or specs — one per claim |
| Rule | No claim without a current source; unverifiable claims are dropped, not reworded |
