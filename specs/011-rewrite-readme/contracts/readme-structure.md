# Contract: README Section Structure

**Feature**: 011-rewrite-readme | **Date**: 2026-12-18

The interface both language files implement. README.md (English) and README.ru.md
(Russian) MUST produce the same section list in the same order with the same facts
(spec FR-007). This contract is the single source for the outline, the frozen platform
statement, the pinned-release mapping, and the forbidden-content list.

## 1. Canonical outline

| # | Section (EN) | Section (RU) | Content rules | Target size |
|---|---|---|---|---|
| 1 | Title + switcher | Заголовок + переключатель | H1 `opencode-limits-pill`; line `[English](README.md) \| [Русский](README.ru.md)` (mirrored on the RU side) | 2–3 lines |
| 2 | What it is | Что это такое | 2–3 plain sentences: pill above the prompt input for supported providers, details dialog on click, configurable refresh interval. No architecture claims | 3–5 lines |
| 3 | Supported providers | Поддерживаемые провайдеры | One summary table — four rows (data model) — columns: provider / billing / pill example / dialog summary — plus one line: any other provider stays hidden with zero requests. No IDs, no render examples, no validation/failure tables | 14–20 lines |
| 4 | Install, update, remove | Установка, обновление, удаление | The three `opencode2` commands; npm package link; PlatformStatement verbatim (below) | 18–25 lines |
| 5 | Configure the refresh interval | Настройка интервала обновления | Option `refreshIntervalSeconds`; default 180 s; accepted 30–3600 whole seconds; jsonc example; malformed/out-of-range silently normalizes to 180 s; applies from the next app start | 12–18 lines |
| 6 | What the pill shows | Что показывает пилюля | The 5-state list in user language with short visual hints (icon/tone); click behavior; one-line note that labels stay on one line | 10–16 lines |
| 7 | If something fails | Если что-то пошло не так | Failed pill `Failed to get data!`; the dialog shows a short safe message (one example); stale keeps last values + reason + last successful update; guarantee: messages never contain keys or response data | 8–12 lines |
| 8 | Development | Разработка | Pointer links only: module READMEs (src/core, src/server, src/gui, src/providers), AGENTS.md, specs/. No scripts, no test layout | 3–6 lines |
| 9 | License | Лицензия | MIT one-liner | 1–3 lines |

Advisory sizes sum to ~82–123 lines — the ≤200 target (FR-009, research §R5) holds with
headroom; the binding metric is the document-level >60% cut.

## 2. Frozen platform statement (verbatim per language)

English:

```markdown
The current release (0.8.0) works on **OpenCode Desktop 2.6.4** (via
`@opencode/plugin@2.6.4`). On an older Desktop release, install the matching version:

- Desktop 2.6.3: `opencode2 plugin add opencode-limits-pill@0.7.0`
- Desktop 2.6.0–2.6.2: `opencode2 plugin add opencode-limits-pill@0.6.0`
- Desktop 2.5.1: `opencode2 plugin add opencode-limits-pill@0.5.0`
```

Russian:

```markdown
Текущий релиз (0.8.0) работает на **OpenCode Desktop 2.6.4** (через
`@opencode/plugin@2.6.4`). На старой версии Desktop установите подходящую версию:

- Desktop 2.6.3: `opencode2 plugin add opencode-limits-pill@0.7.0`
- Desktop 2.6.0–2.6.2: `opencode2 plugin add opencode-limits-pill@0.6.0`
- Desktop 2.5.1: `opencode2 plugin add opencode-limits-pill@0.5.0`
```

Exact wrapping/wording may adapt to the surrounding prose; the version numbers, host
ranges, commands, and the "exactly one named host release" rule are frozen (FR-001–FR-003).

## 3. Providers table (content source)

The section renders as a four-column summary table (provider / billing / pill example /
dialog summary) — maintainer decision on 2026-12-18, superseding the earlier
per-provider-block shape; the per-provider facts below fill the rows. Facts restated
from specs 002/003/004 — display formats in user terms, one pill example each:

- **DeepSeek** — prepaid API balance. Pill example: `$110.00` (multi-currency joined by
  ` · `); when DeepSeek reports insufficient funds the pill shows `Insufficient balance`.
  Dialog: per-currency totals plus a "Sufficient for API calls: Yes/No" line.
- **Z.AI Coding Plan** — personal GLM Coding Plan. Pill example: `5h usage: 4%`.
  Dialog: plan tier (Lite/Pro/Max) with 5-hour and weekly usage windows, credits used,
  and reset times.
- **Moonshot AI** — global Open Platform balance. Pill example: `$49.59`; shows
  `Insufficient balance` when the available balance rounds to zero. Dialog: USD
  breakdown and a sufficiency line.
- **Moonshot AI (China)** — same behavior on the China platform. Pill example: `¥49.59`.
  Dialog: CNY breakdown and a sufficiency line.

## 4. Forbidden-content checklist (FR-005 — must appear in NEITHER file)

Strict response-validation rules; credential-resolution chains; per-condition failure
tables with internal codes; architecture and dependency rules (depcruise, export maps);
local-testing and fixture-adapter instructions; development scripts and test layout; the
verification-state log. Historical spec records and module READMEs are unaffected and
remain the canonical homes.

## 5. Preservation requirements (FR-010)

Language switcher line in both files; MIT license notice in both files. Product strings
(`5h usage: 4%`, `Insufficient balance`, `Failed to get data!`, dialog messages) stay
verbatim English in both languages (research §R6).
