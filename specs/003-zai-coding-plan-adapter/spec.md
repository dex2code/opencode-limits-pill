# Feature Specification: Z.AI Coding Plan Adapter

**Feature Branch**: `003-zai-coding-plan-adapter`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Фича: второй продакшн-адаптер — Z.AI Coding Plan (провайдер `zai-coding-plan`) для пилла лимитов OpenCode Desktop. Пилл показывает использование 5-часового лимита; модалка по клику — название подписки и использование 5-часового и недельного лимитов. Только личные планы. Team Plan и pay-as-you-go провайдер `zai` — вне скоупа." The full research brief behind this feature (verified API facts, agreed UI layout, failure mapping) is incorporated into the requirements, edge cases, and assumptions below.

## Clarifications

### Session 2026-12-14

- Q: Если Z.AI вернёт недельное окно с повреждённой записью (например, без времени сброса или с нечисловым значением), что должен показать плагин? → A: Сбой всего запроса: пилл → `Failed to get data!`, модалка → `Z.AI returned an unexpected usage response.` Повреждённая недельная запись никогда не скрывается молча.
- Q: Если Z.AI вернёт значение вне логического диапазона (percentage больше 100 или used больше лимита окна), показать как есть или трактовать как сбой? → A: Показать как сообщено; сбоем остаются только отрицательные и нечисловые значения.
- Q: Если пользователь подключит ключ Team-плана, плагин отобразит данные как для обычного плана или покажет ошибку «не поддерживается»? → A: Без специальной обработки: ответ отображается по общим правилам, неизвестный tier даёт заголовок `GLM Coding Plan`; отдельной ошибки «Team не поддерживается» нет.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the 5-hour window usage in the pill (Priority: P1)

A user works in an OpenCode Desktop session whose selected model belongs to the official Z.AI Coding Plan provider (`zai-coding-plan`, the personal GLM Coding Plan subscription). After the existing retrieving state, the pill shows how much of the subscription's 5-hour usage window has been consumed, as the percentage reported by Z.AI. Providers other than the official Z.AI Coding Plan provider remain hidden, including Z.AI's separate pay-as-you-go API provider.

**Why this priority**: This is the primary user value: a compact, always-visible answer to "how much of my current 5-hour GLM Coding Plan window have I used?" using real subscription data.

**Independent Test**: Register the production Z.AI Coding Plan adapter with simulated quota responses covering 0%, low, high, and 100% five-hour usage, with and without a weekly entry. Select a `zai-coding-plan` model and verify the pill text for each response, hiding for other providers, refresh replacement, and stale preservation. No real credentials or network calls are required for the automated test.

**Acceptance Scenarios**:

1. **Given** an active model whose provider is the official Z.AI Coding Plan provider and a successful quota response whose 5-hour window reports a used percentage of `4`, **When** the retrieval completes, **Then** the pill shows `5h usage: 4%`.
2. **Given** a successful response whose 5-hour window reports `0`, **When** the retrieval completes, **Then** the pill shows `5h usage: 0%`; the same applies verbatim for `100`.
3. **Given** a successful response whose weekly window is exhausted (`100`) while the 5-hour window reports `4`, **When** the retrieval completes, **Then** the pill still shows `5h usage: 4%`; the weekly window never appears in the pill.
4. **Given** an active model from any other provider, including Z.AI's pay-as-you-go provider, **When** the session is selected, **Then** no pill is shown and no Z.AI Coding Plan request is made.
5. **Given** a loaded 5-hour usage value, **When** a periodic refresh returns a new percentage, **Then** the pill replaces the old percentage with the new one.
6. **Given** a loaded 5-hour usage value, **When** a periodic refresh fails, **Then** the existing stale behavior keeps the last successful pill text and exposes the error reason in the modal.

---

### User Story 2 - Review the subscription name and window usage in the modal (Priority: P2)

A user activates the loaded or stale Z.AI Coding Plan pill to see the subscription name and the full usage picture: the 5-hour window (mandatory) and the weekly window (when Z.AI reports one), each with used and allowance credits, used percentage, and the next reset time. The subscription name appears in the modal title; the reset times replace a subscription validity period, which Z.AI does not provide.

**Why this priority**: The pill shows only one percentage. Users need the per-window credit figures and reset times to plan heavy work, and they need the subscription tier to know which plan the numbers belong to.

**Independent Test**: With simulated quota responses, activate the pill in loaded, weekly-absent, stale, and failed states and verify the exact modal title, block layout, labels, number grouping, reset-time formats, refresh updates, and safe error messages.

**Acceptance Scenarios**:

1. **Given** a loaded response with tier `lite` and windows 5-hour (used `98` of `2000`, `4%`, resetting in 2h 15m at 2026-12-14 19:34 UTC) and weekly (used `1757` of `10000`, `17%`, resetting in 3d 5h 18m at 2026-12-19 15:55 UTC), **When** the user opens the modal, **Then** the title reads `GLM Coding Plan Lite` and the body shows:
   ```text
   5-hour window
   Used: 98 / 2,000 credits (4%)
   Resets in 2h 15m (2026-12-14 19:34 UTC)

   Weekly window
   Used: 1,757 / 10,000 credits (17%)
   Resets in 3d 5h 18m (2026-12-19 15:55 UTC)
   ```
2. **Given** tiers `pro` and `max` in two responses, **When** the user opens the modal for each, **Then** the titles read `GLM Coding Plan Pro` and `GLM Coding Plan Max`.
3. **Given** a response with an unrecognized or missing tier, **When** the user opens the modal, **Then** the title reads `GLM Coding Plan` and the body is unaffected.
4. **Given** a successful response that reports no weekly window entry, **When** the user opens the modal, **Then** only the `5-hour window` block is shown, the state remains loaded (not failed), and the title logic is unchanged.
5. **Given** a stale Z.AI Coding Plan status, **When** the user opens the modal, **Then** the last successful subscription title and window breakdown remain visible together with the refresh error reason and the existing last-successful-update note.
6. **Given** an open Z.AI Coding Plan modal, **When** a refresh succeeds for the same model, **Then** the modal updates to the new title and breakdown without closing.
7. **Given** a Z.AI Coding Plan request fails, **When** the user opens the failed modal, **Then** it shows the applicable actionable error reason from the failures story instead of a blank body or raw provider output.

---

### User Story 3 - Use Coding Plan credentials safely and diagnose failures (Priority: P3)

The adapter uses the credential already configured for the active Z.AI Coding Plan provider connection in OpenCode and never asks for a second plugin-specific key. Z.AI signals rejections inside successful HTTP responses, so the adapter classifies outcomes by the payload's success indicators first. Missing credentials, rejected keys, keys without a plan, rate limits, timeouts, and malformed responses become clear, safe error reasons; secrets and raw provider payloads never reach the UI or logs.

**Why this priority**: A live adapter handles private credentials and an undocumented, drift-prone external API. Safe, actionable failures are required before the adapter is safe to ship.

**Independent Test**: With a credential double and simulated responses for missing credentials, payload-level key rejection inside HTTP 200, HTTP 401/403, plan-less key, 429, 5xx, timeout, network failure, and malformed bodies, verify the exact error reason, the existing failed/stale transitions, and the absence of credential material or raw response text in every user-visible and logged output.

**Acceptance Scenarios**:

1. **Given** a credential is configured for the active Z.AI Coding Plan provider connection in OpenCode, **When** the usage is retrieved, **Then** the adapter uses that active credential without additional plugin configuration.
2. **Given** no credential can be resolved for the provider, **When** retrieval runs, **Then** the pill follows the existing first-retrieval failure behavior and the modal shows `Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.`
3. **Given** Z.AI responds with a successful HTTP status whose payload reports a key-rejection failure, **When** retrieval completes, **Then** it is treated as a failure and the modal shows `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.`
4. **Given** Z.AI responds with HTTP 401 or 403, **When** retrieval fails, **Then** the modal shows `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.`
5. **Given** the credential is a valid Z.AI API key that is not associated with a personal GLM Coding Plan, **When** the payload reports the corresponding failure, **Then** the modal shows `The API key is not associated with a GLM Coding Plan.`
6. **Given** Z.AI responds with HTTP 429, **When** retrieval fails, **Then** the modal shows `Z.AI rate limit reached. Try again later.`
7. **Given** the request times out after 10 seconds, cannot reach the service, or receives HTTP 5xx, **When** retrieval fails, **Then** the modal shows `Z.AI is temporarily unavailable. Try again later.`
8. **Given** Z.AI returns malformed or incomplete quota data or a payload failure, **When** retrieval fails, **Then** the modal shows `Z.AI returned an unexpected usage response.` (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a validated non-success envelope code inside HTTP 200 now shows `Z.AI reported error code N for the usage request.` (`zai-coding-plan.provider_error_code`); a non-JSON HTTP 200 body shows `Z.AI returned a response that was not valid JSON.`; an HTTP status outside the recognized set shows `Z.AI returned unexpected HTTP status N.`.)
9. **Given** any failure or success, **When** the pill, modal, and diagnostics are inspected, **Then** the API key, authorization header, raw response body, and provider-supplied failure descriptions are absent.
10. **Given** the active credential changes, **When** the next retrieval runs, **Then** the adapter uses the newly active credential.

---

### Edge Cases

- Z.AI returns no window entries, omits the 5-hour window, omits a required field, reports a negative or non-numeric value, or duplicates a window. The plugin MUST treat the response as malformed, show `Failed to get data!` in the pill, and show `Z.AI returned an unexpected usage response.` in the modal.
- Z.AI returns only a weekly window entry. The 5-hour window is mandatory; the response MUST be treated as malformed even though the weekly entry itself is well-formed.
- Z.AI returns window entries of kinds other than the recognized 5-hour and weekly credit entries (legacy token/time entries or future kinds). The plugin MUST ignore unknown entries; if ignoring them leaves no 5-hour entry, the response is malformed as above.
- The payload reports a failure code that is neither the key-rejection code nor the plan-less-key code. (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a validated numeric code is now reported verbatim as `Z.AI reported error code N for the usage request.` — still without guessing its semantics; a missing, non-numeric, or out-of-range code MUST fall back to `Z.AI returned an unexpected usage response.`)
- The reset instant has already passed at retrieval time, or is less than a minute away. The window block MUST show the absolute reset time without a relative part, reading `Resets: <YYYY-MM-DD HH:mm> UTC`.
- The reported used percentage is not an integer (for example `4.5`). The plugin MUST display the reported value as-is in the pill and modal rather than rounding or rejecting it.
- A reported value is outside its logical range, such as a percentage above 100 or used credits exceeding the window allowance. The plugin MUST display the values as reported and MUST NOT treat them as failures; only negative or non-numeric values are malformed.
- Reported credit figures are unusually large. The plugin MUST apply thousands grouping to the credit figures in the modal and MUST NOT alter the values themselves.
- Z.AI changes the undocumented API (moved endpoint, changed envelope, renamed fields). The plugin MUST treat any unrecognized shape as a malformed response with the safe unexpected-response reason; the pill follows the existing failed/stale behavior. No crashes, no partial data.
- The active credential is removed while a Z.AI Coding Plan model is selected. The next retrieval fails with the missing-key reason; a previously loaded status follows the existing stale rules.
- The user switches sessions, models, or providers before the response arrives. Existing stateless and late-response-discard rules apply; no previous usage is shown for the new target.
- The provider is configured with a custom endpoint or proxy, or a model from Z.AI's pay-as-you-go provider is selected. Only the official Z.AI Coding Plan provider is supported; the adapter does not read or call custom endpoints, and no pill appears for other providers.
- The user keeps the modal open between refreshes. The relative reset time reflects the moment of the last successful retrieval and does not tick down live; the existing refresh cadence governs updates.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plugin MUST ship a built-in production adapter for the official Z.AI Coding Plan provider identifier `zai-coding-plan` (personal GLM Coding Plan subscriptions), registered in the production provider catalog, so selecting any model from that provider activates the existing pill lifecycle.
- **FR-002**: The adapter MUST retrieve usage using the active credential configured for the Z.AI Coding Plan provider connection in OpenCode. It MUST NOT require a separate plugin key or plugin-specific credential setting.
- **FR-003**: Each retrieval MUST fetch current quota data from Z.AI's official coding-plan quota service. The adapter MUST NOT return a persistent cached result, MUST honor cancellation, and MUST time out after 10 seconds so the pill cannot remain in the retrieving state indefinitely.
- **FR-004**: A successful response consists of a subscription tier and one or more quota window entries. Each recognized entry provides a window kind (5-hour or weekly), a credit allowance, used credits, remaining credits, a used percentage, and a next reset instant. The adapter MUST display these values as reported and MUST NOT derive the percentage from the credit figures, recompute remaining credits, or alter any reported value.
- **FR-005**: In the loaded state, the pill MUST show exactly `5h usage: <percentage>%` where `<percentage>` is the used percentage reported for the 5-hour window. The weekly window MUST NOT appear in the pill.
- **FR-006**: In the loaded and stale states, the modal title MUST be the subscription name derived from the tier: `GLM Coding Plan Lite`, `GLM Coding Plan Pro`, or `GLM Coding Plan Max`; an unrecognized or missing tier MUST yield `GLM Coding Plan`. Providers that supply no subscription name MUST keep the existing generic title. Failed and all other existing fixed titles MUST remain unchanged. Fulfilling this requires the existing status payload to be able to carry an optional modal title alongside the existing texts.
- **FR-007**: In the loaded state, the modal body MUST contain a `5-hour window` block with the exact lines `Used: <used> / <allowance> credits (<percentage>%)` and `Resets in <relative time> (<YYYY-MM-DD HH:mm> UTC)`, where the figures come from the 5-hour entry and the absolute time is the entry's next reset instant in UTC.
- **FR-008**: When a weekly window entry is reported, the modal body MUST contain a `Weekly window` block in the same three-line format, placed after the 5-hour block, with the two blocks separated by one blank line. When no weekly entry is reported, the weekly block MUST be omitted entirely and the state MUST remain loaded.
- **FR-009**: The relative reset time MUST count down to the reset instant in days, hours, and minutes, omitting zero-valued leading units (for example `2h 15m`, `45m`, `3d 5h 18m`). When the reset instant has already passed or is less than one minute away, the line MUST read `Resets: <YYYY-MM-DD HH:mm> UTC` without the relative part. The relative time MUST be computed against the moment of retrieval and MUST NOT tick down live between refreshes. The reset line renders only when the provider reports a reset instant: before a window's first usage request Z.AI omits `nextResetTime` (no reset scheduled) and the block ends after the used-credits line. (Amended 2026-12-29, verified live.)
- **FR-010**: Credit figures in the modal MUST be grouped in thousands (for example `2,000`, `10,000`) with a fixed separator, and all displayed digits and times MUST be locale-independent. The pill, title, and body MUST NOT depend on the user's locale settings.
- **FR-011**: A response MUST be considered successful only when the transport succeeds and the payload itself reports success (success indicator set and success code present). Any response failing this envelope check MUST be classified by the payload failure where recognizable, and otherwise as an unexpected response.
- **FR-012**: A well-formed success MUST contain exactly one recognized 5-hour entry with all required fields present and usable. A missing, duplicated, or malformed 5-hour entry, a duplicated weekly entry, a malformed weekly entry, or a required field that is missing or not a usable number MUST be treated as a failed retrieval, never as a loaded state. Unrecognized entries MUST be ignored as long as one valid 5-hour entry remains.
- **FR-013**: The adapter MUST use only the active Z.AI Coding Plan credential resolved at retrieval time and MUST apply a credential change no later than the next retrieval. It MUST NOT persist the credential, copy it into plugin settings, or expose it to the GUI.
- **FR-014**: When no credential can be resolved, the retrieval MUST fail with the action-guiding message `Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.`
- **FR-015**: When the payload reports a key-rejection failure inside an otherwise successful HTTP response, or Z.AI responds with HTTP 401 or 403, the retrieval MUST fail with `Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.`
- **FR-016**: When the payload reports that the key has no associated personal GLM Coding Plan, the retrieval MUST fail with `The API key is not associated with a GLM Coding Plan.`
- **FR-017**: When Z.AI responds with HTTP 429, the retrieval MUST fail with `Z.AI rate limit reached. Try again later.`
- **FR-018**: When the request times out, cannot reach Z.AI, or receives HTTP 5xx, the retrieval MUST fail with `Z.AI is temporarily unavailable. Try again later.`
- **FR-019**: When Z.AI returns malformed or incomplete quota data, the retrieval MUST fail with `Z.AI returned an unexpected usage response.` (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a validated numeric envelope failure code other than the dedicated codes and the success code MUST fail with `Z.AI reported error code N for the usage request.`; a body that fails JSON parsing MUST fail with `Z.AI returned a response that was not valid JSON.`; an HTTP status outside the recognized set but within 100–599 MUST fail with `Z.AI returned unexpected HTTP status N.`; a status outside 100–599 and non-validated codes fall back to this frozen text.)
- **FR-020**: No pill text, modal text, error reason, or diagnostic output may contain the API key, authorization header, raw response body, or other credential material. Error reasons MUST be limited to the safe messages defined by these requirements or the existing generic fallback; provider-supplied failure descriptions MUST never be surfaced because they may be written in any language.
- **FR-021**: All existing pill, modal, refresh, stale, retry, settings, focus, isolation, and lifecycle behavior from the foundation feature MUST apply unchanged to Z.AI Coding Plan, including showing `Failed to get data!` on first-retrieval failures, preserving the last successful status while stale, and clearing stale on recovery.
- **FR-022**: Only the official `zai-coding-plan` provider identifier activates this adapter. Z.AI's pay-as-you-go provider and all other provider identifiers MUST remain without a pill unless they have their own adapter.

### Key Entities *(include if feature involves data)*

- **Coding Plan Tier**: The subscription level reported by Z.AI (`lite`, `pro`, `max`); it renders the subscription name in the modal title and nothing else.
- **Quota Window Entry**: One usage window reported by Z.AI: its kind (5-hour or weekly), credit allowance, used credits, remaining credits, used percentage, and the instant when the window resets.
- **Z.AI Coding Plan Snapshot**: The normalized display data derived from one successful response: compact pill text, subscription name for the modal title, full modal breakdown text, and the time of the last successful update managed by the existing status lifecycle.
- **Coding Plan Credential**: The API key configured as the active connection for the Z.AI Coding Plan provider in OpenCode. It is used only for retrieval and is never displayed, persisted by the plugin, or sent to the GUI.
- **Z.AI Coding Plan Provider Target**: An active session model whose provider identifier is exactly `zai-coding-plan`; it selects this adapter and participates in the existing target isolation rules.
- **Usage Failure**: A safe, actionable explanation for a missing credential, rejected credential, plan-less key, rate limit, timeout or unavailability, or malformed or unrecognized response.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of successful quota fixtures, the pill text matches `5h usage: <reported 5-hour percentage>%` exactly; in 0% of Z.AI Coding Plan pill displays do the weekly window, credit figures, reset times, or subscription name appear.
- **SC-002**: In 100% of successful quota fixtures, the modal title matches the tier-derived subscription name exactly and the body matches the required block order, headings, labels, thousands grouping, percentage placement, and reset-time formats exactly.
- **SC-003**: In 100% of fixtures without a weekly entry, the weekly block is omitted, the 5-hour block and title are intact, and the state is loaded; in 0% of these fixtures is the response misreported as failed.
- **SC-004**: In 100% of tier fixtures with `lite`, `pro`, `max`, an unrecognized value, and a missing value, the title reads `GLM Coding Plan Lite`, `GLM Coding Plan Pro`, `GLM Coding Plan Max`, `GLM Coding Plan`, and `GLM Coding Plan` respectively.
- **SC-005**: In 100% of missing-credential, key-rejection, plan-less-key, 429, 5xx, timeout, network-failure, and malformed-response tests, the retrieval fails with the specified message, the existing failed or stale presentation is used, and no API key, authorization header, raw response body, or provider-supplied failure description appears in any captured UI or log output.
- **SC-006**: In 100% of credential tests, the adapter uses the active Z.AI Coding Plan credential without plugin-specific credential configuration, and a credential change is reflected by the next retrieval.
- **SC-007**: In 100% of non-Z.AI-Coding-Plan provider tests, including Z.AI's pay-as-you-go provider, the pill is hidden and zero Z.AI Coding Plan usage requests are initiated.
- **SC-008**: A request that never receives a response stops blocking after 10 seconds and the pill leaves the retrieving state within 11 seconds of retrieval start.
- **SC-009**: In 100% of drift-simulation tests (moved endpoint, changed envelope, unknown entry kinds), the adapter produces the safe unexpected-response failure or stale state, never a crash and never partially rendered data.
- **SC-010**: All existing foundation automated tests continue to pass unchanged, and 100% of Z.AI Coding Plan refresh, stale, retry, switch, and focus scenarios follow the existing lifecycle behavior.

### Out of Scope

- Z.AI's pay-as-you-go API provider and any third-party providers proxying GLM models; provider identifiers other than the official `zai-coding-plan`.
- Team Coding Plans and any other organizational or enterprise Z.AI agreements. A credential of such a plan is not specially detected: if the quota service answers for it, the response is displayed per the general rules (an unrecognized tier yields the `GLM Coding Plan` title), and there is no dedicated unsupported-plan error.
- Per-model or per-tool usage breakdowns and historical usage analytics; Z.AI exposes them through separate services that this feature does not call.
- Legacy window entry kinds (token- and time-based quotas) from older Z.AI accounts; the adapter supports only the current credit-based entries and treats anything else as unrecognized.
- Subscription purchase, renewal, or expiry dates; Z.AI's quota service does not provide them, and the plugin MUST NOT invent or estimate them.
- A live ticking countdown between refreshes; OAuth sign-in; key purchasing, top-ups, plan management, or any account actions inside the plugin.
- Persistent caching of usage data or sharing it across sessions, models, or providers.
- Renaming existing fixed pill or modal titles (other than introducing the adapter-supplied subscription name), changing refresh settings, changing focus behavior, or redesigning pill/modal layout.

## Assumptions

- The GLM Coding Plan is Z.AI's personal subscription (tiers Lite, Pro, Max) metered in credits over a rolling 5-hour window and a weekly window. Sources: [GLM Coding Plan Overview](https://docs.z.ai/devpack/overview), [ZCode configuration notes on the credit metering and weekly limit](https://zcode.z.ai/en/docs/configuration).
- The quota service is a GET request to `https://api.z.ai/monitor`'s quota-limit path (`https://api.z.ai/api/monitor/usage/quota/limit`) with the API key in the authorization header without a `Bearer` prefix; a `Bearer` prefix is also accepted, and the plain key is fixed to match Z.AI's official usage tooling. The service is undocumented and has drifted (temporary 401s on the canonical path and a now-defunct alternative path in August 2026; legacy token/time entry kinds replaced by credit entries). Verified live on 2026-12-14 against a personal Lite account. Sources: [Z.AI official usage plugin](https://github.com/zai-org/zai-coding-plugins), [OpenChamber issue #3012 documenting the drift and response shape](https://github.com/openchamber/openchamber/issues/3012).
- Responses use a payload envelope inside HTTP 200: `success` flag, numeric `code`, and `data`. Success requires `success` true and the success code `200`. Rejections arrive inside successful HTTP responses: a wrong key yields code `1000`; a key without an associated personal plan yields code `1113`. The envelope's human-readable message may be non-English and is never surfaced. Verified live on 2026-12-14.
- Field semantics, verified live: `usage` is the window credit allowance, `currentValue` is used credits, `remaining` is unused credits, `percentage` is the used share, `nextResetTime` is the reset instant as epoch milliseconds (optional: absent until the window's first usage request — no reset is scheduled yet; verified live 2026-12-29); the window kind is identified by its unit/number pair (`{unit: 3, number: 5}` = 5 hours, `{unit: 6, number: 1}` = week); `level` is the tier (`lite`, `pro`, `max`).
- The quota service does not return a subscription display name or validity period; the modal title is therefore assembled from `level`, and the window reset times stand in for a validity period. If Z.AI later exposes richer plan metadata, the adapter can be extended without changing the UI contract.
- HTTP 401/403 are mapped to the key-rejected message for consistency with the existing adapter convention, acknowledging that documented API drift has transiently produced 401s for valid keys; a payload-level failure code is the authoritative key-rejection signal.
- Payload failure codes other than key rejection and plan-less key are not documented; the adapter does not guess their semantics. (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): such codes are now surfaced verbatim in the code-bearing reason for diagnosis instead of being collapsed into the unexpected response; non-numeric or out-of-range values remain unexpected.)
- The reset-line fallback for elapsed or imminent resets (`Resets: <date> UTC`) and the relative-time unit omission rule are reasonable defaults chosen to merge the absolute-only format agreed earlier with the relative-time examples requested for this specification.
- The Z.AI Coding Plan provider connection in OpenCode is an API key entered through the provider connect flow (no OAuth); OpenCode exposes the active provider credential and provider identity to the server-side plugin at retrieval time. Source: [Z.AI OpenCode integration guide](https://docs.z.ai/devpack/tool/opencode).
- The plugin interface is English, matching the existing fixed pill and modal copy. Introducing the adapter-supplied subscription name as the loaded/stale modal title is the one deliberate change to existing modal behavior and requires the status payload to carry an optional title; adapters that do not supply one keep the existing generic title, and all fixed titles stay unchanged.
- Live verification requires a valid personal-plan credential and is performed only when one is available; automated tests use simulated responses and require no live credential.
- The adapter is shipped as part of the main plugin package and registered in its production catalog, as required by the foundation feature; no external adapter loading or new runtime dependencies are introduced unless required by the plan and justified there.
