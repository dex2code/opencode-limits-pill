# Quickstart: Validate the README Rewrite

**Feature**: 011-rewrite-readme | **Date**: 2026-12-18

Run from the repository root after implementation. No build, install, or OpenCode
Desktop needed — this is a documentation change. References: section contract
[contracts/readme-structure.md](./contracts/readme-structure.md), entities
[data-model.md](./data-model.md), facts [research.md §R1](./research.md).

## Prerequisites

- Checkout of branch `011-rewrite-readme` with the rewrite applied.
- Network access to the npm registry for the fact checks (read-only `npm view`).
- No runtime changes exist, so `bun run verify` is unaffected; run it only if you want
  the usual all-green sanity output.

## Automated-style checks (commands + expected outcomes)

### 1. Scope — nothing outside the contract changed

```bash
git status --porcelain
```

Expected: only `README.md`, `README.ru.md`, `src/gui/README.md` (plus this feature's
`specs/011-rewrite-readme/` artifacts). `package.json` MUST NOT appear (FR-011).

### 2. Platform facts — statement matches the published release (SC-001, FR-001–FR-003)

```bash
npm view opencode-limits-pill version dependencies
npm view opencode-limits-pill@0.7.0 dependencies
npm view opencode-limits-pill@0.6.0 dependencies
```

Expected: `0.8.0` with `@opencode/plugin: 2.6.4`; `0.7.0` with `2.6.3`; `0.6.0` with
`2.6.0`. The READMEs must claim exactly that: Desktop 2.6.4 via `@opencode/plugin@2.6.4`
as the only named host release, plus the three pinned mappings with commands
(contract §2). Cross-check in both files:

```bash
grep -n "2\.6\.4\|0\.7\.0\|0\.6\.0\|0\.5\.0" README.md README.ru.md
grep -n "opencode2 plugin add opencode-limits-pill@" README.md README.ru.md
```

Expected: statement + three command lines in each file; no claim that 2.6.3 is the
current platform.

### 3. Volume — binding metric (SC-002, FR-009)

```bash
wc -l README.md README.ru.md
```

Expected: both ≤202 lines (binding: >60% cut from ~505/~461); target ≤200.

### 4. Maintainer content absent (FR-005, contract §4)

```bash
grep -nE "is_available|balance_infos|granted_balance|topped_up_balance|credential_missing|credential_rejected|unexpected_response|provider_error_code|invalid_json|unexpected_status" README.md README.ru.md
grep -nE "depcruise|pack:check|fixtures|vitest|biome|lifecycle:check|verify" README.md README.ru.md
grep -nE "provider\.get|integrationID|connection\.resolve|baseURL" README.md README.ru.md
```

Expected: no matches for any of the three commands.

### 5. Preservation (FR-010)

```bash
head -3 README.md README.ru.md
grep -n "MIT" README.md README.ru.md
```

Expected: language switcher in each file's first lines; MIT license line in each.

### 6. Mirror parity (SC/US3, FR-007)

```bash
diff <(grep -c "^#" README.md) <(grep -c "^#" README.ru.md)
paste <(grep "^#" README.md) <(grep "^#" README.ru.md) | wc -l
```

Expected: identical heading count; 9 heading rows (one per contract section) with the
same nesting levels in the same order — Russian titles per contract §1.

### 7. src/gui/README.md accuracy line (FR-006, research §R8)

```bash
grep -n "2\.6\.3" src/gui/README.md   # expected: no matches
grep -n "2\.6\.4" src/gui/README.md   # expected: line 3
git diff --stat src/gui/README.md     # expected: 1 file, 1 insertion(+), 1 deletion(-)
```

## Manual read-through (SC-003)

Perform as a first-time reader, README only:

1. **Platform check ≤ 1 minute (SC-001)**: from the install section alone, answer
   "Desktop 2.6.3 — what do I install?" (expected: pin 0.7.0 with the command) and
   "Desktop 2.6.4 — what do I install?" (expected: latest 0.8.0).
2. **Provider check**: find "my provider" among the four blocks and say what the pill
   will show (one example each, contract §3).
3. **Configure**: set the interval to 90 s from the README's example; state when it
   takes effect (expected: next app start).
4. **Failure interpretation**: given the pill `Failed to get data!`, say what click
   does and what the dialog contains (safe message, no secrets).
5. **Maintenance scan**: confirm none of the contract §4 forbidden-content categories
   appear (visual pass; automated greps in check 4 are the machine-readable form).

## Expected end state

All checks pass → SC-001–SC-005 hold; the feature is ready for
`/speckit.tasks`-driven implementation review or direct review of the two-file diff.
