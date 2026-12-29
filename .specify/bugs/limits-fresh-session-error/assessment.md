# Bug Assessment: Z.AI pill показывает «Failed to get data» в новой сессии до первого запроса к модели

- **Slug**: limits-fresh-session-error
- **Created**: 2026-12-29
- **Source**: pasted text
- **Verdict**: likely valid, needs reproduction
- **Severity**: medium

## Report (verbatim or summarized)

Pasted text (дословно):

> Начал новую сессию в opencode, выбрал модель из подписки z.ai и вижу "Failed to get data"
> Внутри модалки - сообщение про unexpected.
> Ручное обновление - тоже дает эту же ошибку.
> Но если начать диалог, отправить первое сообщение, получить ответ от модели и сразу же обновить вручную - все отображается корректно.
> т.е. такое ощущение, что до отправки первого запроса в модель, плагин не может получить текущий статус от api

URL не передавался; политика доверия URL не применялась.

## Symptom

В новой сессии OpenCode при выбранной модели подписки `zai-coding-plan` пилюля показывает `Failed to get data!`, а модалка — сообщение с «unexpected» (по формулировке репорта; точный текст не указан). Ожидаемое поведение — пилюля показывает статус подписки; вручную и по расписанию повторные запросы тоже падают, пока пользователь не отправит первое сообщение модели, после чего и ручное обновление сразу работает.

## Reproduction

1. Запустить новую сессию OpenCode Desktop, выбрать модель провайдера `zai-coding-plan` (подписка GLM Coding Plan).
2. Дождаться первой выборки пилюли: она переходит из `Retrieving data...` в `Failed to get data!`.
3. Кликнуть по пилюле: в модалке видно сообщение-причину с «unexpected» (предположительно `Z.AI returned an unexpected usage response.`).
4. Нажать Refresh в модалке — та же ошибка.
5. Отправить первое сообщение модели, получить ответ, снова нажать Refresh — данные отображаются корректно.

[NEEDS CLARIFICATION: точный текст сообщения в модалке — он различает гипотезы `unexpected_response` / `unexpected_status(N)` / `credential_missing`.]
[NEEDS CLARIFICATION: воспроизводится ли это, когда в текущее 5-часовое окно уже было использование (т.е. только после простоя > 5 ч), или в каждой новой сессии.]
[NEEDS CLARIFICATION: версия OpenCode Desktop и версия плагина у пользователя.]

## Suspected Code Paths

- `src/providers/zai-coding-plan/client.ts:84-95` — HTTP-запрос к `https://api.z.ai/api/monitor/usage/quota/limit` и вызов `decodeZaiCodingPlanUsage`; любые нераспознанные HTTP-статусы (не 200/401/403/429/5xx) дают `unexpectedStatus`, а валидный JSON, не прошедший декодер, — `unexpectedResponse`.
- `src/providers/zai-coding-plan/usage.ts:136-138` — пустой массив `limits` классифицируется как `unexpectedResponse`; `usage.ts:164` — отсутствие обязательного 5-часового окна (`CREDIT_LIMIT`, `{unit:3, number:5}`) тоже даёт `unexpectedResponse`. Это единственные ветки, где «легитимный» пустой ответ провайдера превращается в «unexpected».
- `src/providers/zai-coding-plan/errors.ts:19-42` и `src/providers/zai-coding-plan/constants.ts:140` — сообщение `Z.AI returned an unexpected usage response.` (`unexpectedResponse`), единственный вид сбоя, дословно содержащий «unexpected» без номера кода/статуса.
- `src/server/credentials.ts:21-49` — альтернативный путь: если до первого обращения к провайдеру цепочка `provider.get → integrationID → connection.active → resolve` не возвращает key-credential, адаптер бросает `credentialMissing` (`adapter.ts:63-65`) с сообщением без слова «unexpected» — противоречит репорту, поэтому приоритет ниже.
- `src/server/status-service.ts:59-62` — сбой адаптера превращается в `ErrorDetail` и показывается в модалке.
- `src/core/subscription-controller.ts:89` — периодические и ручные обновления идут через один и тот же `fetchStatus`, поэтому повторяют тот же результат до появления данных у API.

## Root Cause Hypothesis

Средняя уверенность. Эндпоинт Z.AI `GET /api/monitor/usage/quota/limit` до первого замеренного запроса в текущих окнах, предположительно, возвращает валидный конверт (`success: true`, `code: 200`) без строк использования — пустой `data.limits` либо без обязательной 5-часовой записи `CREDIT_LIMIT` — то есть «данных ещё нет», а не ошибка. Строгий декодер (по design-решению D4 в `specs/003-zai-coding-plan-adapter/research.md`: «`limits` must be a non-empty array», «the 5-hour window is mandatory») классифицирует такое «нет данных» как `unexpected_response`, и пользователь видит вводящее в заблуждение «Z.AI returned an unexpected usage response.» После первого сообщения модели строки использования появляются, тот же эндпоинт отдаёт полный конверт, и обновление начинает работать — что точно совпадает с наблюдаемой корреляцией. Плагин сам к API ходит и до первого сообщения (первая выборка пилюли выполняется сразу при выборе цели), так что формулировка «плагин не может получить статус» означает «API отвечает без данных», а не «запрос не выполняется». Альтернатива с меньшей вероятностью: до первого обращения к провайдеру credential-цепочка (`integration.connection.active`) ещё не активна → `credentialMissing`, но её текст не содержит «unexpected», что противоречит репорту.

## Proposed Remediation

**Preferred**: Отличать «валидный конверт без данных использования» от структурной аномалии. Добавить в zai-адаптере отдельный safe-вид сбоя (по образцу `specs/010-provider-failure-reasons`), например `noUsageData` с кодом `zai-coding-plan.no_usage_data` и точным сообщением вида «Z.AI has no usage data for the current windows yet.». В `decodeZaiCodingPlanUsage` ветки «конверт валиден (`success === true`, `code === 200`), но `limits` пуст или 5-часовое окно отсутствует» возвращают новый kind; все прочие ветки (`data` не объект, дубли окон, повреждённые поля) остаются `unexpectedResponse`. Замороженные состояния пилюли (FR-018/FR-025) не меняются — пилюля по-прежнему `Failed to get data!`, но причина в модалке честная. Честную «успешную» отрисовку сделать нельзя, не изобретая данных: формат пилюли `5h usage: N%` требует 5-часового окна (FR-004 запрещает выводить значения).

**Alternatives** (optional):
- Спека-поправка: новое состояние пилюли «No usage yet» (не-ошибочное, свой label) — лучший UX, но меняет замороженный GUI-контракт (`i18n/en.ts` байт-в-байт заморожен, `data-model.md`, `contracts/ui-state.md`); существенно больший blast radius.
- Сначала зафиксировать фактическую форму ответа live-проверкой (read-only ключ, как в D1 `specs/003-.../research.md`): если до первого запроса приходит `success: false` с конкретным кодом — точечно замапить этот код тем же новым видом сбоя. Дешёвая проверка перед правкой декодера.

**Files likely to change**:
- `src/providers/zai-coding-plan/usage.ts`
- `src/providers/zai-coding-plan/errors.ts`
- `src/providers/zai-coding-plan/constants.ts`
- `tests/unit/providers/zai-coding-plan/usage.test.ts`
- `tests/unit/providers/zai-coding-plan/adapter-failures.test.ts`
- `tests/unit/providers/zai-coding-plan/status-integration.test.ts` (фикстура с пустым `limits`)

**Tests to add or update**:
- Декодер: `success:true, code:200` + `limits: []` → `noUsageData`; отсутствие 5-часового окна при валидном конверте → `noUsageData`; `data` не объект / дубли / битые поля → по-прежнему `unexpectedResponse`; коды 1000/1113 не меняют поведения.
- Adapter/failures: стабильное сообщение и код нового вида сбоя; `providerErrorCode` и `unexpectedStatus` не затронуты.
- Контракт-сьют (`tests/contract/adapter-suite.ts`), если он перечисляет виды сбоев.

## Risks & Considerations

- Классификация сбоев заморожена спекой 010: новый вид сбоя — это spec-поправка (расширение по тому же образцу, что `providerErrorCode`), иначе `/speckit.bug.fix` разойдётся с контрактами `contracts/failure-reasons.md`.
- Слишком широкое отнесение к «нет данных» замаскирует реальный дрейф API: новый kind должен требовать строго валидного конверта (`success === true` и `code === 200`).
- Живую форму ответа до первого запроса никто не фиксировал (research D1 верифицировал только ключ с использованием) — перед фиксом стоит выполнить одно read-only обращение к API.
- CI без сети и ключей: фиксация только детерминированными фикстурами; live-проверка — ручной шаг.

## Open Questions

- [NEEDS CLARIFICATION: точный текст в модалке при сбое (полный скриншот/копия) — различает `unexpected_response` / `unexpected_status(N)` / `credential_missing`.]
- [NEEDS CLARIFICATION: воспроизводится ли при активном (свежем) 5-часовом окне из предыдущей сессии.]
- [NEEDS CLARIFICATION: версии OpenCode Desktop и плагина; работает ли ручное обновление сразу после получения первого ответа модели (по репорту — да).]
