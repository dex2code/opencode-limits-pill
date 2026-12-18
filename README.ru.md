# opencode-limits-pill

[English](README.md) | **Русский**

Пилюля статуса подписки и баланса для OpenCode Desktop с учётом активного провайдера:
компактная пилюля над полем ввода промпта для модели активной сессии, диалог с деталями
по требованию и настраиваемая частота обновления. Логика провайдеров живёт во встроенных
адаптерах; core, сервер, RPC и GUI от провайдера не зависят. Тестовый fixture-адаптер в
`tests/fixtures/` служит для ручной валидации и никогда не публикуется.

## Поддерживаемые провайдеры

| Провайдер           | Provider ID       | Модель биллинга                  | Пилюля (loaded)                                             | Модалка                            |
| ------------------- | ----------------- | -------------------------------- | ----------------------------------------------------------- | ---------------------------------- |
| DeepSeek            | `deepseek`        | предоплаченный баланс API        | итоги по валютам через ` · ` или `Insufficient balance`     | итоги по валютам + достаточность   |
| Z.AI Coding Plan    | `zai-coding-plan` | личная подписка GLM Coding Plan  | `5h usage: <N>%`                                            | тариф + окна 5 часов и неделя      |
| Moonshot AI (глоб.) | `moonshotai`      | предоплаченный баланс Open Platform | доступный баланс, округлённый до сотых, или `Insufficient balance` | разбор `USD` + достаточность |
| Moonshot AI (Китай) | `moonshotai-cn`   | предоплаченный баланс Open Platform | как глобальная, `¥`                                      | разбор `CNY` + достаточность       |

Адаптер активен только для своего точного идентификатора провайдера; любой другой —
альтернативные идентификаторы, прокси, подписочные провайдеры Kimi For Coding — остаётся
скрытым без единого запроса. Добавление — модуль в `src/providers/<provider-id>/` и одна
регистрация в `src/providers/index.ts`; см.
[src/providers/README.md](src/providers/README.md).

### DeepSeek (`deepseek`)

Предоплаченный баланс с оплатой по факту (pay-as-you-go), а не квота подписки; плагин не
придумывает проценты, даты сброса, квоты, историю расходования или пополнение.

**Пилюля и детали**

- Достаточно (`is_available: true`): общий баланс каждой валюты в порядке ответа через
  ` · ` — `$110.00`, `¥50.00`, `¥50.00 · $110.00`; прочий валидный код выводится как
  `<CODE> <amount>` (например, `EUR 12.00`).
- DeepSeek сообщает о недостатке (`is_available: false`): ровно `Insufficient balance` —
  состояние loaded, открываемое, не ошибка.
- Детали: блок на каждую валюту в порядке ответа, затем строка достаточности:

```text
USD
Total balance: $110.00
Granted balance: $10.00
Topped-up balance: $100.00

Sufficient for API calls: Yes
```

Финальная строка отражает `is_available` буквально. Суммы выводятся как получены: не
разбираются, не округляются, не дополняются, не суммируются, не конвертируются. Без
завершающего перевода строки.

**Строгая валидация ответа** — ответ недоверенный, принимается только если:

- значение верхнего уровня — plain object, `is_available` — булево, `balance_infos` —
  непустой массив;
- каждый элемент содержит `currency`, `total_balance`, `granted_balance`,
  `topped_up_balance`;
- `currency` подходит под `^[A-Z]{3}$` и уникальна;
- каждый баланс — строка по `^\d+(?:\.\d+)?$` (знак, пробелы, экспонента, запятая,
  числовой JSON — ошибка).

Неизвестные свойства игнорируются; порядок элементов и строки сумм сохраняются
байт-в-байт. `total_balance` не обязан равняться `granted + topped`; итог `"0.00"` с
пометкой «достаточно» или положительный итог с пометкой «недостаточно» показываются как
есть. Всё остальное — отсутствующие поля, пустой список, дубликаты, неожидаемый
HTTP-статус — делает запрос неудачным.

**Учётные данные** — активный credential провайдера `deepseek` (сохранённый ключ или
`DEEPSEEK_API_KEY` из окружения), разрешаемый при каждом запросе по цепочке
`provider.get` → `integrationID` → `connection.active` → `connection.resolve` (только
`type: "key"`, непустой ключ). Специфичной настройки ключа нет, кэша нет; изменение
применяется не позднее следующего запроса. Ключ используется только в заголовке
`Authorization` и никогда не попадает в GUI, вывод RPC, ошибки, логи или хранилище.

**Запрос** — `GET https://api.deepseek.com/user/balance` с
`Authorization: Bearer <apiKey>` и `Accept: application/json`. Переопределения
`settings.baseURL` и прокси игнорируются; без ретраев и кэша. Жёсткий таймаут 10 секунд
ограничивает всё получение даже если транспорт игнорирует abort; отмена остаётся
невидимой; таймаут, сетевая ошибка и HTTP 5xx дают `unavailable`. Транспорт внедряется
при композиции (стандартный `fetch` рантайма).

**Ошибки** — фиксированные безопасные английские строки; неудача первого запроса
показывает failed-пилюлю, последующие сохраняют баланс stale с сообщением.

| Условие | Сообщение в модалке | Код |
|---|---|---|
| Нет пригодного credential | `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.` | `deepseek.credential_missing` |
| HTTP 401/403 | `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.` | `deepseek.credential_rejected` |
| HTTP 402 | `DeepSeek reports insufficient balance.` | `deepseek.insufficient_balance` |
| HTTP 429 | `DeepSeek rate limit reached. Try again later.` | `deepseek.rate_limited` |
| Таймаут, сетевая ошибка, HTTP 5xx | `DeepSeek is temporarily unavailable. Try again later.` | `deepseek.unavailable` |
| Не-JSON тело на HTTP 200 (пустое, HTML, текст, ошибка разбора) | `DeepSeek returned a response that was not valid JSON.` | `deepseek.invalid_json` |
| Прочий HTTP-статус (100–599 вне распознанного набора) | `DeepSeek returned unexpected HTTP status N.` | `deepseek.unexpected_status` |
| Искажённые/неопознанные данные баланса (неверная сумма/валюта, дубликаты, пустой список) | `DeepSeek returned an unexpected balance response.` | `deepseek.unexpected_response` |

HTTP 402 — ошибка; внутриканальный `is_available: false` — состояние loaded
`Insufficient balance`. Неожиданные исключения вне `ProviderAdapterError` заменяются
fallback `Subscription data could not be retrieved.` Ключи, заголовки, сырые тела и stack
trace никогда не выдаются.

Источники: [Get User Balance](https://api-docs.deepseek.com/api/get-user-balance),
[Error Codes](https://api-docs.deepseek.com/quick_start/error_codes/),
[Integrate with OpenCode](https://api-docs.deepseek.com/quick_start/agent_integrations/opencode/).

### Z.AI Coding Plan (`zai-coding-plan`)

Личные подписки GLM Coding Plan (Lite/Pro/Max), тарифицируемые в кредитах по скользящим
окнам 5 часов и неделя. Pay-as-you-go провайдер `zai` и прокси скрыты; Team-планы не
поддерживаются и специально не определяются — неопознанный тариф показывается под общим
заголовком `GLM Coding Plan`. Сервис квот не документирован и уже менялся, поэтому любая
незнакомая форма ответа безопасно трактуется как unexpected response.

**Пилюля и детали**

- Пилюля: `5h usage: <N>%` — процент 5-часового окна как сообщено (`5h usage: 4%`,
  `5h usage: 4.5%`); недельное окно в пилюле не появляется.
- Заголовок деталей: `GLM Coding Plan Lite|Pro|Max`; неизвестный или отсутствующий тариф —
  общий `GLM Coding Plan`.
- Детали: обязательный блок 5-часового окна и, если сообщён, недельный блок; тысячи в
  кредитах группируются запятыми; строки сброса сочетают относительный отсчёт с
  абсолютным моментом UTC (без `Intl`):

```text
5-hour window
Used: 98 / 2,000 credits (4%)
Resets in 2h 15m (2026-12-14 19:34 UTC)

Weekly window
Used: 1,757 / 10,000 credits (17%)
Resets in 2d 5h 18m (2026-12-16 22:37 UTC)
```

Отсчёт отражает момент последнего успешного получения и обновляется с каденцией refresh
(«вживую» не тикает); когда до сброса меньше минуты или он прошёл — только абсолютное
время.

**Строгая валидация ответа** — классификация по конверту:

- успех требует `success: true` и `code: 200`;
- код конверта `1000` или HTTP 401/403 — ключ отклонён; `1113` — нет личного плана; оба
  распознаются независимо от `success`; прочий неуспешный конверт — unexpected response;
- `data.limits` — непустой массив; распознаются только записи `CREDIT_LIMIT` с окнами
  `{unit: 3, number: 5}` (5 часов) и `{unit: 6, number: 1}` (неделя), прочие игнорируются;
- запись 5-часового окна обязательна; дубликат или повреждённая распознанная запись
  (любое из `usage`, `currentValue`, `remaining`, `percentage`, `nextResetTime`
  отсутствует, не число или отрицательное) приводит к сбою всего запроса; опциональная
  недельная запись, если есть, должна быть корректной;
- значения вне логических диапазонов (процент > 100, использовано больше лимита)
  показываются как сообщено; неизвестные поля игнорируются. Легаси-записи token/time
  безопасно дают unexpected response.

**Учётные данные и запрос** — активный credential `zai-coding-plan` (API-ключ через
connect-флоу, без OAuth), разрешается на каждый запрос по той же цепочке, что и у
DeepSeek; ничего не кэшируется. Фиксированный запрос:
`GET https://api.z.ai/api/monitor/usage/quota/limit` с сырым ключом
(`Authorization: <apiKey>`, без `Bearer`), `Accept-Language: en-US,en`,
`Content-Type: application/json`; `settings.baseURL` и прокси игнорируются; жёсткий
таймаут 10 секунд; без ретраев и кэша. Описания отказов провайдера наружу не выдаются;
ключ, заголовки и сырые тела не попадают в UI, RPC, ошибки или логи.

**Ошибки**

| Условие | Сообщение в модалке | Код |
|---|---|---|
| Нет пригодного credential | `Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_missing` |
| Конверт `1000` или HTTP 401/403 | `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.` | `zai-coding-plan.credential_rejected` |
| Конверт `1113` | `The API key is not associated with a GLM Coding Plan.` | `zai-coding-plan.no_plan` |
| HTTP 429 | `Z.AI rate limit reached. Try again later.` | `zai-coding-plan.rate_limited` |
| Таймаут, сетевая ошибка, HTTP 5xx | `Z.AI is temporarily unavailable. Try again later.` | `zai-coding-plan.unavailable` |
| Код ошибки конверта внутри HTTP 200 (валидное число, не `1000`/`1113`/`200`) | `Z.AI reported error code N for the usage request.` | `zai-coding-plan.provider_error_code` |
| Не-JSON тело на HTTP 200 (пустое, HTML, текст, ошибка разбора) | `Z.AI returned a response that was not valid JSON.` | `zai-coding-plan.invalid_json` |
| Прочий HTTP-статус (100–599 вне распознанного набора) | `Z.AI returned unexpected HTTP status N.` | `zai-coding-plan.unexpected_status` |
| Искажённая/неопознанная структура ответа; отсутствующий, нечисловой или вне диапазона код конверта | `Z.AI returned an unexpected usage response.` | `zai-coding-plan.unexpected_response` |

Источники: [GLM Coding Plan Overview](https://docs.z.ai/devpack/overview) и
[подключение Z.AI к OpenCode](https://docs.z.ai/devpack/tool/opencode).

### Moonshot AI (`moonshotai`, `moonshotai-cn`)

Один общий адаптер инстанцируется дважды: `moonshotai` (глобальная Open Platform) и
`moonshotai-cn` (Китай). Изоляция платформ структурная — экземпляр обращается только к
своему эндпоинту со своим credential, поэтому глобальный ключ никогда не уходит на
китайский сервис и наоборот. Предоплаченный баланс; подписочные концепции не изобретаются.

**Пилюля и детали**

- Достаточно: доступный баланс, округлённый до двух знаков — арифметическое округление,
  половины от нуля на точном полученном десятичном значении (`2.123456` → `$2.12`,
  `2.1` → `$2.10`) — с символом платформы (`$49.59` / `¥49.59`).
- Недостаточно (отображённый баланс `0.00`, то есть полученный баланс округляется до нуля
  или меньше — граница, на которой отклоняются inference-вызовы): ровно
  `Insufficient balance`, состояние loaded, открываемое. Вердикт вычисляется по той же
  округлённой цифре, что показана, — отображение и вердикт не могут разойтись.
- Детали: заголовок с кодом валюты платформы, три подписанные округлённые строки, строка
  достаточности из округлённого доступного баланса:

```text
USD
Available balance: $49.59
Voucher balance: $46.59
Cash balance: $3.00

Sufficient for API calls: Yes
```

Китай показывает `CNY`/`¥` и никогда — валюту или значения глобальной платформы.
Отрицательные суммы выводят минус перед символом (`-$2.50` из `-2.5`); округлившийся до
нуля минус теряет. Без завершающего перевода строки и собственного заголовка.

**Строгая валидация ответа** — принимается только plain object с `code` ровно числом `0`,
plain-object `data` и конечными JSON-числами `available_balance`, `voucher_balance`,
`cash_balance` (любой знак; строка — ошибка). `scode`, `status` и неизвестные поля
игнорируются. Значения переносятся как получены; округление применяется только при выводе.

**Учётные данные и запрос** — каждый экземпляр разрешает активный credential своего
провайдера на каждый запрос (сохранённый ключ или `MOONSHOT_API_KEY`); ничего не кэшируется
и не сохраняется. Фиксированный запрос:
`GET https://api.moonshot.ai/v1/users/me/balance` или
`GET https://api.moonshot.cn/v1/users/me/balance` с `Authorization: Bearer <apiKey>` и
`Accept: application/json`; переопределения и прокси игнорируются; без ретраев и кэша;
жёсткий таймаут 10 секунд; транспорт внедряется при композиции (`fetch` рантайма).

**Ошибки** — `<Name>`: `Moonshot AI` или `Moonshot AI (China)`.

| Условие | Сообщение в модалке | Код |
|---|---|---|
| Нет пригодного credential | `<Name> API key is not configured. Connect the <Name> provider in OpenCode.` | `moonshotai[-cn].credential_missing` |
| HTTP 401/403 (включая кросс-платформенный mismatch ключа) | `<Name> rejected the API key. Reconnect the <Name> provider in OpenCode.` | `moonshotai[-cn].credential_rejected` |
| HTTP 429 | `<Name> rate limit reached. Try again later.` | `moonshotai[-cn].rate_limited` |
| Таймаут, сетевая ошибка, HTTP 5xx | `<Name> is temporarily unavailable. Try again later.` | `moonshotai[-cn].unavailable` |
| Код ошибки конверта внутри HTTP 200 (валидное число ≠ `0`) | `<Name> reported error code N for the balance request.` | `moonshotai[-cn].provider_error_code` |
| Не-JSON тело на HTTP 200 (пустое, HTML, текст, ошибка разбора) | `<Name> returned a response that was not valid JSON.` | `moonshotai[-cn].invalid_json` |
| Прочий HTTP-статус (100–599 вне распознанного набора) | `<Name> returned unexpected HTTP status N.` | `moonshotai[-cn].unexpected_status` |
| Искажённый конверт/значения; отсутствующий, нечисловой или вне диапазона код | `<Name> returned an unexpected balance response.` | `moonshotai[-cn].unexpected_response` |

Отдельного вида для HTTP 402 нет: низкий баланс приходит как данные в теле ответа
(`available_balance <= 0` → состояние loaded `Insufficient balance`).

Источники: [эндпоинт баланса (глобальная)](https://platform.moonshot.ai/docs/api/balance),
[эндпоинт баланса (Китай)](https://platform.moonshot.cn/docs/api/balance),
[справочник ошибок платформы](https://platform.kimi.ai/docs/api/errors.md).

## Возможности

### Пилюля

- Показывается только для модели маршрутизированной сессии, у чьего `providerID` есть
  адаптер; иначе скрыта, без запросов статуса и таймеров.
- Смена цели (сессия, модель, вариант, провайдер) уничтожает предыдущую цель: запросы
  прерываются, таймеры отменяются, поздние ответы игнорируются, снимки не переиспользуются.
- Текст — одна строка (хост обрезает); пилюли retrieving/failed/stale активируются кликом
  и с клавиатуры (Enter/Space).

| Состояние | Текст пилюли | Вид | Активация |
|---|---|---|---|
| Скрыта | пилюли нет | — | — |
| Retrieving | `Retrieving data...` | иконка `status` | ничего не делает |
| Loaded | `pillText` адаптера | иконка `status` | открывает диалог деталей |
| Failed | `Failed to get data!` | `circle-x`, danger | открывает диалог ошибки |
| Stale | последний успешный `pillText` | `circle-exclamation`, warning | открывает детали + ошибку + пометку об обновлении |

### Диалог деталей

- Loaded: заголовок от адаптера (например, `GLM Coding Plan Lite`) или общий
  `Subscription status`; содержимое — `detailText` как обычный текст с переносами.
- Failed: заголовок `Subscription data unavailable`; содержимое — безопасное сообщение
  или `Subscription data could not be retrieved.`, если оно пустое.
- Stale: заголовок от адаптера или `Subscription status (stale)`; содержимое — последний
  успешный `detailText`, затем причина ошибки, затем
  `Last successful update: <локализованное время>`, разделённые пустыми строками.
- Открытый диалог обновляется на месте без закрытия. Закрывается по `Close`, Escape,
  клику вне или смене цели; во время retrieving не открывается.
- Кнопка `Refresh` в футере (рядом с `Close`, фокус остаётся на `Close`) запускает
  немедленный запрос в каждом открываемом состоянии. Пока запрос выполняется, диалог
  остаётся открытым с замороженным содержимым, контрол показывает `Refreshing...` и не
  нажимается; пилюля сохраняет прежний вид до прихода результата.
- Фокус: кнопка Close при открытии; при закрытии фокус возвращается к пилюле, пока она
  смонтирована, иначе — в поле ввода; teardown закрывает диалог без восстановления.

### Планирование обновлений

- Немедленный запрос при активации, затем каждые 180 секунд; single-flight — следующее
  обновление планируется после завершения текущего.
- Кнопка `Refresh` в диалоге запускает дополнительный немедленный запрос по требованию
  (single-flight с плановыми обновлениями); следующее плановое обновление отсчитывается
  от его завершения.
- Смена интервала переносит отложенное обновление без перезапуска приложения.
- После успешной загрузки неудачное обновление помечает пилюлю stale с причиной ошибки;
  неудача первого запроса показывает `Failed to get data!`.
- Отмена никогда не видима пользователю. `Clock`, `Scheduler` и `IntervalReader`
  внедряются; контроллер не владеет таймерами напрямую.

### Конфигурация

Интервал обновления — опция плагина `refreshIntervalSeconds` в opencode.json(c)
пользователя: страницы настроек нет, плагин ничего не хранит сам:

```jsonc
{ "plugins": [{ "package": "opencode-limits-pill",
                "options": { "refreshIntervalSeconds": 90 } }] }
```

- По умолчанию 180 с; допустимы целые секунды 30–3600. Отсутствующие, некорректные и вне
  диапазона значения тихо нормализуются к 180 с — ошибка нигде не показывается.
- Значение читается один раз при старте окна; изменение применяется со следующего запуска
  приложения.
- Конфигурация принадлежит пользователю и по построению переживает обновления плагина и
  приложения. Кастомные интервалы, сохранённые релизом 0.5.x в старом host store, не
  переносятся — задайте опцию заново.

### Установка, обновление, удаление

```bash
opencode2 plugin add opencode-limits-pill
opencode2 plugin update opencode-limits-pill
opencode2 plugin remove opencode-limits-pill
```

Опубликовано на npm как
[opencode-limits-pill](https://www.npmjs.com/package/opencode-limits-pill). `add`
устанавливает обе части плагина; `update` заменяет код, сохраняя пользовательскую
конфигурацию (опции opencode.json(c)) и не более одной пилюли и расписания на окно;
`remove` не оставляет пилюли, диалога или фонового обновления. Платформа: **OpenCode
Desktop 2.6.3** (GUI-контракт Psychoscript 1.21 через `@opencode/plugin@2.6.3`). Более
ранние релизы OpenCode Desktop 2.6.x (2.6.0–2.6.2) этим релизом не поддерживаются:
оставайтесь на опубликованной линейке 0.6.0 (закрепите установку). OpenCode Desktop 2.5.1:
линейка 0.5.x (закрепите установку).

## Архитектура

```text
src/core       фреймворк-независимые контракты, автомат состояний, контроллер, настройки, отображение ошибок
src/rpc.ts     общий типизированный RPC-контракт (StatusRpc)
src/providers  production-каталог и адаптеры DeepSeek / Z.AI Coding Plan / Moonshot
src/server     настройка плагина, реестр, сервис статуса, резолвер credential OpenCode, RPC-хост
src/gui        оконная половина Psychoscript (TypeScript, эмитится в dist/gui): проекция пилюли,
               диалог, RPC-клиент, композиция рантайма
```

Экспорты пакета: `.` — серверный плагин `opencode-limits-pill`; `./rpc` — типизированный
`StatusRpc`; `./gui-experimental` — файл манифеста Psychoscript `dist/gui/plugin.toml`
(папка плагина содержит эмитнутую оконную половину и переиспользуемые модули core).

`bun run depcruise` (`.dependency-cruiser.cjs`) контролирует: циклов нет; `core` не
импортирует GUI, server, providers, RPC, Solid, OpenCode SDK, Effect, Electron; `gui` не
импортирует `server` и `providers`; `server` не импортирует `gui`; `providers` зависят
только от `core` и своих файлов; `rpc.ts` не импортирует реализации.

У TUI нет своей части плагина. Сервер регистрирует `listProviders` и `fetchStatus` через
`StatusRpc`; GUI узнаёт каталог, декодирует ответы каноническими декодерами и запрашивает
статус только для активного поддерживаемого провайдера. Документация модулей:
[core](src/core/README.md), [server](src/server/README.md), [gui](src/gui/README.md),
[providers](src/providers/README.md).

## Локальное тестирование

### С подключённым аккаунтом

```bash
bun run build
```

Укажите глобальному `opencode.json(c)` на этот репозиторий:

```jsonc
{
  "plugins": [{ "package": "/absolute/path/to/opencode-limits-pill" }]
}
```

Перезапустите OpenCode Desktop, подключите официального провайдера, выберите его модель и
следуйте quickstart провайдера: DeepSeek
[specs/002-deepseek-balance-adapter/quickstart.md](specs/002-deepseek-balance-adapter/quickstart.md),
Z.AI
[specs/003-zai-coding-plan-adapter/quickstart.md](specs/003-zai-coding-plan-adapter/quickstart.md),
Moonshot
[specs/004-moonshot-balance-adapters/quickstart.md](specs/004-moonshot-balance-adapters/quickstart.md).
Никогда не вставляйте реальный API-ключ в логи, issues или чат.

### Fixture-адаптер

```bash
bun run build
bun run fixtures:build # генерирует tests/fixtures/plugin
```

Добавьте его в `opencode.json(c)`:

```jsonc
{
  "plugins": [
    {
      "package": "/absolute/path/to/opencode-limits-pill/tests/fixtures/plugin",
      "options": {
        "providerID": "zai-coding-plan",
        "mode": "success",
        "pillText": "42% left",
        "detailText": "Hourly limit: 42% remaining\nResets in 35 minutes"
      }
    }
  ]
}
```

Опции: `providerID` (точное совпадение), `mode` (`success`, `fail`, `slow`, `fail-once`,
`fail-after-success`), `pillText`, `detailText`, `errorMessage`, необязательные `slowMs`
(по умолчанию 1000) и `secret` для проверок утечек. Полная матрица — в
[specs/001-provider-limits-pill/quickstart.md](specs/001-provider-limits-pill/quickstart.md).

## Разработка

Требования: Node.js >= 22.12, Bun 1.4.5, OpenCode Desktop 2.6.3 для ручных проверок.

```bash
bun install
bun run verify                        # typecheck (сервер + оконная половина), Biome,
                                      # dependency-cruiser, Vitest, эмит Psychoscript
bun run pack:check                    # экспорты + содержимое npm-тарболла
bun run fixtures:build                # tests/fixtures/plugin для ручной валидации
bun run lifecycle:check <specifier>   # add/list/update/remove (нужен opencode2 в PATH)
```

Отдельные скрипты: `typecheck`, `lint`, `depcruise`, `test`, `build`. `pack:check`
требует эмитнутую папку `dist/gui` (plugin.toml + init.js); `lifecycle:check` принимает
спецификатор или `OPENCODE_PLUGIN_SPECIFIER`.

Структура тестов: `tests/contract/` (общий контрактный набор адаптеров + покрытие по
провайдерам); `tests/unit/core|server|providers` и `tests/unit/gui` (рантайм оконной
половины: drift-guard литералов, валидация опций, статус-клиент, проекция пилюли,
контроллер-рантайм, рендер диалога, планировщик); `tests/helpers/`
(детерминированные дубли, включая fake-библиотеку UI для Psychoscript-рендереров).
Package guard (`pack:check`) требует серверную точку входа, RPC, эмитнутую папку
Psychoscript-плагина и файлы встроенных адаптеров, а отвергает legacy GUI-бандл,
`tests/`, `specs/`, `scripts/`, `.specify/`, фикстуры и неожиданные адаптеры в тарболле.

### Текущее состояние проверок

- Все автоматические гейты проходят (`verify`, `pack:check`, `fixtures:build`).
- Живая валидация DeepSeek — документированный ручной шаг
  ([specs/002](specs/002-deepseek-balance-adapter/quickstart.md)); автоматические тесты
  используют детерминированные дубли.
- Живая валидация Z.AI ещё не выполнялась
  ([specs/003](specs/003-zai-coding-plan-adapter/quickstart.md)); тесты используют дубли и
  фикстуру живой формы ответа.
- Живая валидация Moonshot выполнена 2026-12-14 с официальным ключом `moonshotai`:
  реальный эндпоинт вернул `available_balance 4.9495897`, отображённый как `$4.95` с
  округлённым блоком `USD` и `Sufficient for API calls: Yes`; кросс-платформенный mismatch
  ключа дал `credential_rejected` китайской платформы, отсутствие ключа Китая —
  `credential_missing`, ключ ни разу не попал в вывод
  ([specs/004](specs/004-moonshot-balance-adapters/quickstart.md)). Успешный путь Китая
  остаётся ручным шагом (ключа `moonshotai-cn` нет); Desktop-проверка пилюли пройдена
  2026-12-14. Автотесты используют детерминированные дубли обеих платформ.
- Desktop-валидация базового UI записана в
  [specs/001](specs/001-provider-limits-pill/quickstart.md); нативный жизненный цикл
  проверен 2026-12-14 на `opencode-limits-pill@0.1.0` (тот же quickstart, §8), все
  [задачи 001](specs/001-provider-limits-pill/tasks.md) завершены.

## Лицензия

MIT
