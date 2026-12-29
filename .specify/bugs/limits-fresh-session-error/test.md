# Bug Verification: Z.AI «Failed to get data» в новой сессии до первого запроса

- **Slug**: limits-fresh-session-error
- **Tested**: 2026-12-29
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

Баг больше не воспроизводится: пользователь выполнил живую репродукцию из assessment в OpenCode Desktop после установки фикса («Перетестировал, все работает») — пилюля и модалка в состоянии «активное 5h-окно без чат-запросов» работают корректно. Автоматический эквивалент (точное захваченное live-тело через продакшен-цепочку → `loaded`, `5h usage: 0%`, 5h-блок без строки сброса) и весь гейт проекта зелёные; регрессий не найдено.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix, live) | ручные шаги assessment в OpenCode Desktop, выполнил пользователь | pass | Сообщение пользователя 2026-12-29: «Перетестировал, все работает» — то же состояние, в котором ранее воспроизводился `Failed to get data!` |
| Reproduction (post-fix, автоэквивалент) | `tests/unit/providers/zai-coding-plan/status-integration.test.ts` — захваченное live-тело через `createProductionAdapters` + StatusRpc + `projectPill` + `renderDetailsCompat` | pass | `loaded`, пилюля `5h usage: 0%`, 5h-блок без `Resets`, weekly — со сбросом |
| New / updated tests | `bunx vitest run tests/unit/providers/zai-coding-plan` | pass | 7 файлов / 95 тестов, включая три новых по фиксу |
| Regression suite | `bun run verify` → `vitest run` | pass | 43 файла / 530 тестов |
| Lint / type-check | `bun run verify` → `tsc --noEmit` ×2, `biome check`, `depcruise` | pass | 110 файлов biome без замечаний; 0 dependency-нарушений |
| Build | `bun run verify` → `bun scripts/build-gui.ts` | pass | `dist/gui` эмитится |

## Output Excerpts

- `bunx vitest run tests/unit/providers/zai-coding-plan` → `Test Files 7 passed (7)`, `Tests 95 passed (95)`
- `bun run verify` → `Checked 110 files in 45ms. No fixes applied.` / `✔ no dependency violations found (54 modules, 99 dependencies cruised)` / `Test Files 43 passed (43)`, `Tests 530 passed (530)` / `dist/gui: Psychoscript window half emitted (gui/, core/, plugin.toml)`

## Residual Risks

- Живая проверка выполнена пользователем и зафиксирована с его слов, не агентом; состояние «weekly-окно без `nextResetTime`» (если Z.AI такое присылает) покрыто общим кодовым путём, но отдельным тестом не зафиксировано.
- Другие отсутствующие поля строки (`usage`/`currentValue`/`remaining`/`percentage`) по-прежнему строго падают как `unexpectedResponse` — намеренно.
- Спека-документы (`specs/003-zai-coding-plan-adapter`) ещё описывают `nextResetTime` как обязательное поле — правка контрактов остаётся follow-up из `fix.md`.

## Recommendation

Закрыть баг — verified end-to-end: живая репродукция не воспроизводится, автоэквивалент и полный гейт зелёные. Остаточные шаги вне рамки бага: спека-поправка об опциональном `nextResetTime` (D4/D5, FR-009 в `specs/003-zai-coding-plan-adapter`) и, при желании, отдельный тест «weekly без nextResetTime».
