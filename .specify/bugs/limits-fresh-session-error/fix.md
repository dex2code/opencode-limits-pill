# Bug Fix: Z.AI «Failed to get data» в новой сессии до первого запроса (отсутствующий nextResetTime)

- **Slug**: limits-fresh-session-error
- **Fixed**: 2026-12-29
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Причина подтверждена live-захватом (тело приложено пользователем): до первого чат-запроса в активном 5-часовом окне Z.AI присылает валидный конверт (`success:true`, `code:200`, непустой `limits`) с 5h-строкой `CREDIT_LIMIT {unit:3, number:5}`, у которой **нет `nextResetTime`** (сброс ещё не назначен). Строгий декодер требовал это поле и падал в `decodeWindow` → `unexpected_response` («Z.AI returned an unexpected usage response.»). Фикс: `nextResetTime` стал опциональным — отсутствие сохраняется как «сброс не назначен», форматтер опускает строку сброса в модалке, пилюля честно показывает `5h usage: 0%` по отчётенному `percentage`. Данные при этом реально есть (0/2000 кредитов), поэтому вариант из assessment (`noUsageData` на пустой `limits`) был бы неверным — он не исправил бы воспроизведение и скрыл бы отображаемые данные.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/providers/zai-coding-plan/usage.ts` | modified | `ZaiCodingPlanWindowUsage.nextResetAt: number \| undefined`; `decodeWindow`: отсутствие поля — ок, присутствующее битое значение (NaN/null/строка/отрицательное) — по-прежнему сбой; docstring обновлён |
| `src/providers/zai-coding-plan/format.ts` | modified | `formatResetLine(resetAt, nowMs)`; блок окна включает строку сброса только при `nextResetAt !== undefined`; пилюля без изменений (считается по `percentage`) |
| `tests/helpers/zai-coding-plan.ts` | modified | `WireQuotaEntry.nextResetTime` опционален; добавлен `liveQuotaResponseBeforeFirstUsage()` — дословно захваченное live-тело до первого запроса |
| `tests/unit/providers/zai-coding-plan/usage.test.ts` | added tests | захваченное тело декодируется (5h без сброса + weekly со сбросом); `nextResetTime: null` → `unexpectedResponse` |
| `tests/unit/providers/zai-coding-plan/format.test.ts` | added tests | блок 5h без строки сброса; бланк-разделение блоков, когда сброс есть только у weekly |
| `tests/unit/providers/zai-coding-plan/status-integration.test.ts` | added test | e2e через StatusRpc: захваченное тело → `loaded`, пилюля `5h usage: 0%`, модалка без строки сброса у 5h-блока |

Diff: 6 файлов, +150/−16.

## Diff Highlights

`src/providers/zai-coding-plan/usage.ts`:

```ts
if (nextResetTime !== undefined && !isNonNegativeFiniteNumber(nextResetTime)) {
  return undefined
}
// … credit figures / percentage — как раньше, обязательные …
return { …, nextResetAt: nextResetTime } // number | undefined
```

`src/providers/zai-coding-plan/format.ts`:

```ts
const lines = [heading, `${ZAI_DETAIL_LABELS.usedPrefix}${used}…`]
if (window.nextResetAt !== undefined) {
  lines.push(formatResetLine(window.nextResetAt, nowMs))
}
return lines.join(ZAI_DETAIL_LABELS.lineSeparator)
```

## Tests Added or Updated

- `tests/unit/providers/zai-coding-plan/usage.test.ts` — «accepts the live no-usage-yet response whose 5-hour entry has no reset instant» — фиксирует захваченную форму: 5h-окно с `nextResetAt: undefined`, weekly со сбросом; плюс `nextResetTime: null` остаётся `unexpectedResponse`.
- `tests/unit/providers/zai-coding-plan/format.test.ts` — «omits the reset line when no reset is scheduled» и «keeps blank-line separation when only the weekly window reports a reset».
- `tests/unit/providers/zai-coding-plan/status-integration.test.ts` — «loads the live no-usage-yet response captured before the window's first chat request» — путь целиком: адаптер → StatusService → RPC → `loaded`.

## Local Verification

- Commands run: `bun run verify` → typecheck (tsc ×2) OK; `biome check` — «Checked 110 files… No fixes applied»; depcruise — «no dependency violations (54 modules)»; `vitest run` — **43 files / 530 tests passed**; build GUI OK.
- Manual checks: захваченное пользователем live-тело вставлено в тесты как фикстура `liveQuotaResponseBeforeFirstUsage()`; воспроизведение «до первого запроса» покрыто e2e-тестом.

## Deviations from Assessment

Существенное отклонение по триггеру и способу фикса (зафиксировано после live-проверки, применено с подтверждения пользователя):

- Assessment предполагал триггер «пустой `limits` или отсутствие 5h-строки» и предлагал вид сбоя `noUsageData`. Захваченное тело показало: `limits` непустой, 5h-строка есть, отсутствует только `nextResetTime`; падение происходит внутри `decodeWindow`, поэтому предложенный фикс не менял бы поведение.
- Корректный фикс — опциональный `nextResetTime` с отображением доступных данных (пилюля `5h usage: 0%`, модалка без строки сброса), а не новый вид сбоя: данные в ответе есть и отображаемы, «Failed to get data!» было бы ложью.
- Scope расширен относительно «Files likely to change» assessment: добавлен `src/providers/zai-coding-plan/format.ts` и `tests/helpers/zai-coding-plan.ts` — следствие уточнённого триггера.
- Open-вопросы assessment о форме ответа закрыты live-захватом; вопрос о воспроизведении в свежем окне подтверждён формулировкой пользователя («запрос внутри 5-часового окна, в этом окне ещё не было запросов чата»).

## Follow-ups

- Спека-поправка по образцу `specs/010-provider-failure-reasons`: задокументировать опциональность `nextResetTime` в `specs/003-zai-coding-plan-adapter` (`data-model.md` «Required finite number ≥ 0», `contracts/zai-coding-plan-usage.md` стр. 107, D4/D5) и условность строки сброса (FR-009).
- Наблюдаемость: если Z.AI начнёт присылать `nextResetTime` с некорректным типом — это по-прежнему строгий сбой (`unexpected_response`); при повторении стоит переоценить.
- Возможный дрейф: если Z.AI начнёт опускать кредитные поля/`percentage` — текущие тесты это ловят как `unexpectedResponse`.

## Live Evidence

Тело, захваченное пользователем 2026-12-29 (запрос внутри активного 5h-окна без чат-запросов в нём; перед вставкой проверено на отсутствие чувствительных данных — usage-цифры и tier):

```json
{"code":200,"msg":"Operation successful","data":{"limits":[{"type":"CREDIT_LIMIT","unit":3,"number":5,"usage":2000,"currentValue":0,"remaining":2000,"percentage":0},{"type":"CREDIT_LIMIT","unit":6,"number":1,"usage":10000,"currentValue":1281,"remaining":8718,"percentage":12,"nextResetTime":1798905316983}],"level":"lite"},"success":true}
```
