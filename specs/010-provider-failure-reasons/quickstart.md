# Quickstart: Provider Failure Reasons

Feature: `/specs/010-provider-failure-reasons/spec.md` · Date: 2026-12-18

Runnable validation for the failure-reason split (SC-001…SC-007). References:
[contracts/failure-reasons.md](./contracts/failure-reasons.md),
[data-model.md](./data-model.md). Implementation details belong in `tasks.md`.

## Prerequisites

- Node.js >= 22.12, Bun 1.4.5; the repository checked out at this branch.
- No credentials or network access required: all failure causes are exercised with
  deterministic doubles, as in the existing suites.

## Automated gates (SC-004, SC-006, SC-007)

```bash
bun run verify        # dual typecheck, Biome, dependency-cruiser, Vitest, dist emit
```

Expected: every gate passes with zero warnings and zero skipped checks. The new-reason
coverage is green (every documented message + code per [contracts](./contracts/failure-reasons.md)
asserted in the contract suite and unit suites), and every pre-existing test — in
particular all frozen-text and pill-behavior cases — passes **unchanged or with only the
documented remappings** (DeepSeek/Z.AI/Moonshot status-table rows for previously
catch-all statuses now expect the status message; the invalid-JSON cases expect the
non-JSON message).

Targeted runs while iterating:

```bash
bunx vitest run tests/unit/providers        # client status tables, decoders, adapter failures
bunx vitest run tests/contract              # exact texts + codes + secret safety
```

Expected: the contract suite asserts each documented reason pair — exact message, exact
code, and no harness secret in the message (SC-005).

## Fallback rules spot-check (SC-003, SC-005, FR-005, FR-008)

The suites include the adversarial fixtures; confirm they cover at minimum:

- envelope code as string (`"1000"` / `"2"`), fractional (`1.5`), negative (`-3`), and
  oversized (`1000000`) → frozen structural message each time, value never interpolated;
- Z.AI success code `200` in a failed envelope and Moonshot code `0` with unusable
  figures → frozen structural message (success codes never rendered as error codes);
- statuses `999`/`600`/`99` → frozen structural message; `302`/`418`/`404` →
  `… returned unexpected HTTP status 302.` (etc.) with the number.

Expected: 100% of these fixtures produce the frozen text; 0% interpolate the rejected
value (SC-003, SC-005).

## Documentation consistency (FR-015)

```bash
grep -n "provider_error_code\|invalid_json\|unexpected_status" README.md README.ru.md \
  specs/002-deepseek-balance-adapter/spec.md specs/003-zai-coding-plan-adapter/spec.md \
  specs/004-moonshot-balance-adapters/spec.md \
  specs/008-codebase-review-hardening/contracts/frozen-contracts.md
grep -n "provider_error_code\|invalid_json\|unexpected_status" package.json   # must NOT match
```

Expected: the README failure tables (both languages) list the new reasons with the exact
messages and codes; specs 002/003/004 and frozen-contracts §3 name the split; no stray
code suffixes outside the documented places.

```bash
grep '"version"' package.json   # "0.8.0"
```

## Desktop smoke (SC-006 — no behavioral regressions)

1. `bun run fixtures:build`, install the build into OpenCode Desktop 2.6.3 per the
   [009 quickstart §Install](../009-opencode-2.6.2-compat/quickstart.md) (local package
   path in opencode.json(c)) next to the fixture plugin.
2. Select a supported model with a working credential: pill loads as today; a refresh
   against a stopped network (offline toggle) shows `Failed to get data!` on first
   retrieval and the stale behavior with the unavailable message on refresh — identical
   to the current release.
3. Open the details dialog on the failure: the error section renders the reason text
   with no layout, focus, or close-behavior changes.

Expected: zero pill/state/dialog regressions; failure reasons remain plain single
messages. (Fault injection for the three new causes is not reproducible live without a
provider-side incident — their exact texts are contract-enforced by the automated
coverage above.)

## Success criteria mapping

| Check | Covers |
|-------|--------|
| Automated gates section | SC-004, SC-006, SC-007 |
| Fallback rules spot-check | SC-003, SC-005 |
| Documentation consistency | FR-015 (FR-010 codes, FR-001–FR-009 texts) |
| Desktop smoke | SC-006 |
