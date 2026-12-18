# Feature Specification: Moonshot Balance Adapters

**Feature Branch**: `004-moonshot-balance-adapters`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Делаем второй пакет продакшн-адаптеров к pay-as-you-go платформе Moonshot AI: официальные провайдеры OpenCode `moonshotai` (глобальный, api.moonshot.ai) и `moonshotai-cn` (Китай, api.moonshot.cn). Подписки у компании нет — только prepaid-баланс Open Platform; нужно изучить документацию баланса и предложить, чем для этого провайдера заполняются pill и модальное окно. Подписка Kimi Code (kimi-code-plan-*) в этот скоуп не входит."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the Moonshot prepaid balance in the pill (Priority: P1)

A user works in an OpenCode Desktop session whose selected model belongs to one of the two official Moonshot AI pay-as-you-go providers: `moonshotai` (global Open Platform) or `moonshotai-cn` (China Open Platform). After the existing retrieving state, the pill shows the account's available prepaid balance, rendered with the platform's currency symbol. When Moonshot reports an available balance at or below zero — the documented point at which inference API calls start failing — the pill calls that out explicitly instead of showing a meaningless amount. All other providers remain hidden, including Moonshot's own Kimi For Coding subscription providers.

**Why this priority**: This is the primary user value: a compact, always-visible answer to "how much prepaid Moonshot balance do I have left?" using real account data, available for both supported platforms.

**Independent Test**: Register the production Moonshot adapters with simulated balance responses covering sufficient and insufficient balances on both platforms, including zero and negative cash values. Select a model from each provider and verify the pill text, the insufficient-balance label, hiding for non-Moonshot providers, refresh replacement, and stale preservation. No real credentials or network calls are required for the automated test.

**Acceptance Scenarios**:

1. **Given** an active model whose provider is `moonshotai` and a successful balance response reporting available balance `49.58894`, voucher balance `46.58893`, and cash balance `3.00001`, **When** the retrieval completes, **Then** the pill shows `$49.58894`.
2. **Given** an active model whose provider is `moonshotai-cn` and an equivalent successful response, **When** the retrieval completes, **Then** the pill shows `¥49.58894` — the China platform's currency, never the global platform's.
3. **Given** a successful response reporting an available balance of `0`, **When** the retrieval completes, **Then** the pill shows `Insufficient balance` in the loaded state, not the failed state.
4. **Given** a successful response reporting a negative cash balance with a positive available balance, **When** the retrieval completes, **Then** the pill shows the positive available balance; the negative cash figure appears only in the modal.
5. **Given** an active model from any other provider — including the Kimi For Coding subscription providers, providers serving Kimi models under other identifiers, and the existing DeepSeek and Z.AI Coding Plan providers — **When** the session is selected, **Then** no pill is shown and no Moonshot balance request is made.
6. **Given** a loaded Moonshot balance for one platform, **When** the user switches to a model of the other Moonshot platform, **Then** the pill is replaced by that platform's balance retrieved from its own platform's service; neither platform's balance is reused for the other.
7. **Given** a loaded Moonshot balance, **When** a periodic refresh fails, **Then** the existing stale behavior keeps the last successful balance in the pill and exposes the error reason in the modal.

---

### User Story 2 - Review the balance breakdown in the modal (Priority: P2)

A user activates the loaded or stale Moonshot pill to see the full account balance picture: the available balance they can spend, the voucher (free-credit) balance, and the cash balance — which Moonshot may report as negative to indicate owed money — plus whether the account can currently call the inference API. The modal presents the platform's currency so a global-platform balance is never mistaken for a China-platform one.

**Why this priority**: The pill shows only the spendable total. Moonshot separates voucher and cash funds and allows a negative cash balance; users need the breakdown to understand what is spendable, what is free credit, and why calls may be blocked.

**Independent Test**: With simulated balance responses, activate the pill in loaded, insufficient, negative-cash, stale, and failed states on both platforms and verify the exact labels, amounts, currency headings, sufficiency line, refresh updates, and safe error messages.

**Acceptance Scenarios**:

1. **Given** a loaded `moonshotai` balance with available `49.58894`, voucher `46.58893`, and cash `3.00001`, **When** the user opens the modal, **Then** it shows:
   ```text
   USD
   Available balance: $49.58894
   Voucher balance: $46.58893
   Cash balance: $3.00001

   Sufficient for API calls: Yes
   ```
2. **Given** a loaded `moonshotai-cn` balance, **When** the user opens the modal, **Then** the same layout appears with the heading `CNY` and `¥`-prefixed amounts.
3. **Given** a loaded response whose available balance is `0` or negative, **When** the user opens the modal, **Then** the balance values are shown exactly as reported and the final line reads `Sufficient for API calls: No`.
4. **Given** a loaded response with cash balance `-2.5` and voucher balance `8`, **When** the user opens the modal, **Then** the cash line reads `Cash balance: -$2.5` and the voucher and available lines show the positive reported values.
5. **Given** a stale Moonshot balance, **When** the user opens the modal, **Then** the last successful breakdown remains visible together with the refresh error reason and the existing last-successful-update note.
6. **Given** an open Moonshot modal, **When** a refresh succeeds for the same model, **Then** the modal updates to the new breakdown without closing.
7. **Given** a Moonshot request fails, **When** the user opens the failed modal, **Then** it shows the applicable actionable error reason from the failures story instead of a blank body or raw provider output.

---

### User Story 3 - Use Moonshot credentials safely and diagnose failures (Priority: P3)

Each Moonshot adapter uses the credential already configured for its own provider connection in OpenCode — a key entered through the provider connect flow or an environment-provided key when that is the active connection — and never asks for a second plugin-specific key. Moonshot issues independent keys per platform, so a key from one platform used with the other platform's service is rejected; the adapters keep the platforms separate end to end. Missing, rejected, rate-limited, timed-out, and malformed responses become clear, safe error reasons; secrets and raw provider payloads never reach the UI or logs.

**Why this priority**: A live adapter handles private credentials and two regionally isolated services. Safe, actionable failures are required before the adapters are safe to ship.

**Independent Test**: With a credential double and simulated responses for missing credentials, HTTP 401/403, 429, 5xx, timeout, network failure, cross-platform key use, and malformed bodies, verify the exact error reason, the existing failed/stale transitions, and the absence of credential material or raw response text in every user-visible and logged output.

**Acceptance Scenarios**:

1. **Given** a credential is configured for the active Moonshot provider connection in OpenCode, **When** the balance is retrieved, **Then** the adapter uses that active credential without additional plugin configuration.
2. **Given** no credential can be resolved for the `moonshotai` provider, **When** retrieval runs, **Then** the pill follows the existing first-retrieval failure behavior and the modal shows `Moonshot AI API key is not configured. Connect the Moonshot AI provider in OpenCode.`
3. **Given** no credential can be resolved for the `moonshotai-cn` provider, **When** retrieval runs, **Then** the modal shows `Moonshot AI (China) API key is not configured. Connect the Moonshot AI (China) provider in OpenCode.`
4. **Given** the platform responds with HTTP 401 or 403 — including the documented cross-platform key mismatch — **When** retrieval fails, **Then** the modal shows `Moonshot AI rejected the API key. Reconnect the Moonshot AI provider in OpenCode.` for the global provider and `Moonshot AI (China) rejected the API key. Reconnect the Moonshot AI (China) provider in OpenCode.` for the China provider.
5. **Given** the platform responds with HTTP 429, **When** retrieval fails, **Then** the modal shows `Moonshot AI rate limit reached. Try again later.` (global) or `Moonshot AI (China) rate limit reached. Try again later.` (China).
6. **Given** the request times out after 10 seconds, cannot reach the service, or receives HTTP 5xx, **When** retrieval fails, **Then** the modal shows `Moonshot AI is temporarily unavailable. Try again later.` (global) or `Moonshot AI (China) is temporarily unavailable. Try again later.` (China).
7. **Given** the platform returns malformed or incomplete balance data, a non-success envelope, or an unexpected HTTP status, **When** retrieval fails, **Then** the modal shows `Moonshot AI returned an unexpected balance response.` (global) or `Moonshot AI (China) returned an unexpected balance response.` (China). (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a validated non-zero envelope code inside HTTP 200 now shows `<Name> reported error code N for the balance request.` (`moonshotai[-cn].provider_error_code`); a non-JSON HTTP 200 body shows `<Name> returned a response that was not valid JSON.`; an HTTP status outside the recognized set shows `<Name> returned unexpected HTTP status N.`.)
8. **Given** any failure or success, **When** the pill, modal, and diagnostics are inspected, **Then** the API key, authorization header, raw response body, and other credential material are absent.
9. **Given** the active credential changes for a Moonshot provider, **When** the next retrieval runs, **Then** the adapter uses the newly active credential, and each platform's adapter continues to use only its own platform's credential and service.

---

### Edge Cases

- The response envelope reports a non-zero code, or the envelope or any required balance figure is missing, non-numeric, or not a usable finite number. The plugin MUST treat the response as malformed, show `Failed to get data!` in the pill, and show the platform's unexpected-balance-response reason in the modal. (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a validated non-zero envelope code is now reported as the code-bearing reason `<Name> reported error code N for the balance request.`; a missing, non-numeric, or out-of-range code keeps the frozen unexpected-balance-response reason.)
- The available balance is exactly `0`. Moonshot documents the boundary as less than or equal to zero, so the pill MUST show `Insufficient balance`, not a zero amount.
- The cash balance is negative while the available balance is positive. The plugin MUST display both exactly as reported and derive sufficiency only from the available balance.
- The voucher balance is reported with a value outside its documented non-negative range. The plugin MUST display the value as reported and MUST NOT invent a validation failure the service does not define; only missing or unusable numbers are malformed.
- Reported figures carry more fractional digits than the documented examples. The plugin MUST render the reported value in full exact decimal form without rounding, grouping, or unit conversion.
- The response carries no currency field. The plugin MUST take the displayed currency from the platform being queried (USD for the global provider, CNY for the China provider) and MUST NOT mix currencies across platforms.
- A global-platform key is configured while a China-platform model is selected, or vice versa. The retrieval fails with the key-rejected reason per the documented platform key isolation; the plugin never substitutes one platform's credential for the other.
- The pill must display an amount long enough to overflow. Existing one-line truncation and composer geometry rules apply; the complete breakdown remains available in the modal.
- The user switches sessions, models, or providers before the response arrives. Existing stateless and late-response-discard rules apply; no previous balance is shown for the new target.
- The active credential is removed while a Moonshot model is selected. The next retrieval fails with the platform's missing-key reason; a previously loaded balance follows the existing stale rules.
- The provider is configured with a custom endpoint or proxy. Only the official platform balance services are supported; the adapters do not read or call custom balance endpoints.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plugin MUST ship built-in production adapters for the official Moonshot AI pay-as-you-go provider identifiers `moonshotai` (global platform) and `moonshotai-cn` (China platform), registered in the production provider catalog, so selecting any model from either provider activates the existing pill lifecycle. The two adapters MUST behave identically except for their platform's balance service, currency, and display name.
- **FR-002**: Each adapter MUST retrieve the balance using the active credential configured for its own Moonshot provider connection in OpenCode, including an environment-provided key when that is the active connection. It MUST NOT require a separate plugin key or plugin-specific credential setting.
- **FR-003**: Each retrieval MUST fetch current balance data from that platform's official account balance service — the global service for `moonshotai` and the China service for `moonshotai-cn`, at the same balance path each platform documents. The adapters MUST NOT return a persistent cached balance, MUST honor cancellation, and MUST time out after 10 seconds so the pill cannot remain in the retrieving state indefinitely.
- **FR-004**: A successful response consists of a success envelope and three balance figures: the available balance, the voucher balance, and the cash balance. The adapter MUST display these values as reported and MUST NOT derive any of them from the others, convert currencies, round, or regroup digits — except for the sufficiency signal defined in FR-006.
- **FR-005**: In the loaded state, the pill MUST show the reported available balance prefixed with the platform currency symbol: `$` for `moonshotai` and `¥` for `moonshotai-cn`, rendered in full reported precision, locale-independent.
- **FR-006**: When the reported available balance is less than or equal to zero, the pill MUST show exactly `Insufficient balance` in the loaded state, must remain openable, and MUST NOT be treated as a failed retrieval. Sufficiency MUST be derived solely from the reported available balance against this documented boundary; it is the only value the adapter derives.
- **FR-007**: In the loaded state, the modal MUST show the platform currency code (`USD` or `CNY`) as the heading, followed by the exact labels `Available balance:`, `Voucher balance:`, and `Cash balance:`, each followed by the currency-formatted amount. After one blank line, the modal MUST show exactly one line `Sufficient for API calls: Yes` or `Sufficient for API calls: No`.
- **FR-008**: A negative cash balance MUST be rendered with the minus sign before the currency symbol (for example `-$2.5`). A response with a non-success envelope, a missing or unusable required figure, or an unexpected HTTP status MUST be treated as a failed retrieval, never as a loaded state.
- **FR-009**: The two adapters MUST stay independent: each resolves only its own provider's active credential, calls only its own platform's balance service, and renders only its own platform's currency and display name. Neither platform's credential, service, or currency MAY be reused as a fallback for the other.
- **FR-010**: The adapters MUST use only the active credentials resolved at retrieval time and MUST apply a credential change no later than the next retrieval. They MUST NOT persist credentials, copy them into plugin settings, or expose them to the GUI.
- **FR-011**: When no credential can be resolved for a provider, the retrieval MUST fail with the action-guiding message `Moonshot AI API key is not configured. Connect the Moonshot AI provider in OpenCode.` (global) or `Moonshot AI (China) API key is not configured. Connect the Moonshot AI (China) provider in OpenCode.` (China).
- **FR-012**: When the platform rejects the credential with HTTP 401 or 403, the retrieval MUST fail with `Moonshot AI rejected the API key. Reconnect the Moonshot AI provider in OpenCode.` (global) or `Moonshot AI (China) rejected the API key. Reconnect the Moonshot AI (China) provider in OpenCode.` (China).
- **FR-013**: When the platform responds with HTTP 429, the retrieval MUST fail with `Moonshot AI rate limit reached. Try again later.` (global) or `Moonshot AI (China) rate limit reached. Try again later.` (China).
- **FR-014**: When the request times out, cannot reach the platform, or receives HTTP 5xx, the retrieval MUST fail with `Moonshot AI is temporarily unavailable. Try again later.` (global) or `Moonshot AI (China) is temporarily unavailable. Try again later.` (China).
- **FR-015**: When the platform returns malformed or incomplete balance data, a non-success envelope, or any other unexpected HTTP status, the retrieval MUST fail with `Moonshot AI returned an unexpected balance response.` (global) or `Moonshot AI (China) returned an unexpected balance response.` (China). (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a validated non-zero envelope code MUST fail with `<Name> reported error code N for the balance request.`; a body that fails JSON parsing MUST fail with `<Name> returned a response that was not valid JSON.`; an HTTP status outside the recognized set but within 100–599 MUST fail with `<Name> returned unexpected HTTP status N.`; a status outside 100–599 and non-validated codes fall back to this frozen text.)
- **FR-016**: No pill text, modal text, error reason, or diagnostic output may contain the API key, authorization header, raw response body, or other credential material. Error reasons MUST be limited to the safe messages defined by these requirements or the existing generic fallback.
- **FR-017**: All existing pill, modal, refresh, stale, retry, settings, focus, isolation, and lifecycle behavior from the foundation feature MUST apply unchanged to both Moonshot providers, including showing `Failed to get data!` on first-retrieval failures, preserving the last successful balance while stale, and clearing stale on recovery.
- **FR-018**: Only the official `moonshotai` and `moonshotai-cn` provider identifiers activate these adapters. The Kimi For Coding subscription providers and every other provider identifier, including providers that serve Kimi models under a different identifier, MUST remain without a pill unless they have their own adapter.
- **FR-019**: The adapters MUST NOT present invented subscription-plan concepts for Moonshot: no percentage remaining, spend period, quota reset or renewal time, remaining token quota, concurrency or rate-limit display, historical usage, or top-up action.
- **FR-020**: The existing generic pill and modal titles, labels, refresh setting, and focus behavior MUST remain unchanged by this feature.

### Key Entities *(include if feature involves data)*

- **Moonshot Platform**: One of the two supported pay-as-you-go Open Platforms (global, China). The platform fixes the balance service, the display currency, and the provider display name used in messages; nothing else differs between the adapters.
- **Moonshot Balance Figures**: The three reported amounts of one account: the available balance (spendable funds; at or below zero blocks inference calls), the voucher balance (free credits), and the cash balance (paid funds, which may be negative to indicate owed money).
- **Moonshot Balance Snapshot**: The normalized display text derived from one successful balance response: compact pill text, full modal breakdown text, and the time of the last successful update managed by the existing status lifecycle.
- **Moonshot Credential**: The API key configured as the active connection for one Moonshot provider in OpenCode. Platform keys are mutually isolated; a credential is used only for its own platform's retrieval and is never displayed, persisted by the plugin, or sent to the GUI.
- **Moonshot Provider Target**: An active session model whose provider identifier is exactly `moonshotai` or `moonshotai-cn`; it selects the matching adapter and participates in the existing target isolation rules.
- **Balance Failure**: A safe, actionable explanation for a missing credential, rejected credential (including cross-platform key mismatch), rate limit, timeout or unavailability, or malformed response.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of successful balance fixtures covering both platforms and full-precision amounts, the pill text matches the required available-balance format exactly; in 0% of Moonshot displays does the plugin show a percentage, reset time, renewal date, plan name, or token quota.
- **SC-002**: In 100% of successful balance fixtures, the modal breakdown matches the required currency heading, labels, formatted amounts, blank-line layout, and `Sufficient for API calls: Yes/No` line exactly; in 0% of fixtures is a platform's balance rendered with the other platform's currency.
- **SC-003**: In 100% of responses with an available balance at or below zero, the pill shows `Insufficient balance` in the loaded state, the pill remains openable, and the modal shows the reported balances and `Sufficient for API calls: No`; 0% of these responses are misreported as failed retrievals.
- **SC-004**: In 100% of missing-credential, 401/403, 429, 5xx, timeout, network-failure, cross-platform-key, and malformed-response tests, the retrieval fails with the specified platform-specific message, the existing failed or stale presentation is used, and no API key, authorization header, raw response body, or credential material appears in any captured UI or log output.
- **SC-005**: In 100% of credential tests, each adapter uses its own platform's active credential without plugin-specific credential configuration, a credential change is reflected by the next retrieval, and no credential of one platform is ever sent to the other platform's service.
- **SC-006**: In 100% of non-Moonshot provider tests — including the Kimi For Coding subscription providers and providers serving Kimi models under other identifiers — the pill is hidden and zero Moonshot balance requests are initiated.
- **SC-007**: A request that never receives a response stops blocking after 10 seconds and the pill leaves the retrieving state within 11 seconds of retrieval start.
- **SC-008**: All existing foundation automated tests continue to pass unchanged, and 100% of Moonshot refresh, stale, retry, switch, and focus scenarios follow the existing lifecycle behavior.

### Out of Scope

- Kimi For Coding subscription providers (`kimi-code-plan-global`, `kimi-code-plan-cn`) and every subscription metering concept: coding-plan windows, plan quotas, plan names, or subscription status. The pay-as-you-go Open Platform exposes no subscription plan, and the plugin MUST NOT invent one.
- Organization-level Admin APIs (daily bills, product bills, request details, organization account balance) and any historical usage, spend analytics, per-request cost, pricing tables, rate-limit dashboards, or concurrency-limit display.
- Third-party providers that proxy Kimi models, custom balance endpoints, or provider identifiers other than the official `moonshotai` and `moonshotai-cn`.
- Top-up, recharge, API-key management, budget settings, or other account actions inside the plugin.
- Persistent caching of Moonshot balances or sharing balance data across sessions, models, or providers.
- Renaming generic pill or modal titles, changing refresh settings, changing focus behavior, or redesigning pill/modal layout.

## Assumptions

- The two official OpenCode pay-as-you-go Moonshot providers are `moonshotai` (global, `https://api.moonshot.ai/v1`) and `moonshotai-cn` (China, `https://api.moonshot.cn/v1`); the Kimi For Coding subscription is served by the separate providers `kimi-code-plan-global` and `kimi-code-plan-cn` and is excluded from this feature. Source: the models.dev provider catalog that OpenCode's provider list is built from (verified 2026-12-14 against `models.dev/api.json`).
- Each platform documents the same balance endpoint, `GET /v1/users/me/balance` with the API key as a Bearer credential. Global: `https://api.moonshot.ai/v1/users/me/balance`, amounts in USD. China: `https://api.moonshot.cn/v1/users/me/balance`, amounts in CNY. Sources: [Check Balance (global)](https://platform.moonshot.ai/docs/api/balance), [查询余额 (China)](https://platform.moonshot.cn/docs/api/balance).
- The balance response carries `code` (0 indicates success), `data` with the three numeric figures `available_balance`, `voucher_balance`, `cash_balance`, plus `scode` and `status`. `available_balance` includes cash and voucher funds; at or below zero the account cannot call the inference API (inference requests then fail with `exceeded_current_quota_error`). `cash_balance` may be negative (owed money), in which case `available_balance` equals `voucher_balance`; `voucher_balance` is documented as non-negative. Sources: the two balance pages above.
- `status` and `scode` carry no documented semantics, so success is keyed off the documented `code = 0` rule and their values are ignored; a non-zero code is treated as an unexpected response. The documented responses for the balance endpoint are 200, 401, and 500; any other HTTP status is treated as unexpected. (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a non-zero validated envelope code is now surfaced verbatim in the code-bearing reason for diagnosis; non-numeric or out-of-range codes remain the frozen unexpected response.)
- Documented error meanings: 401 authentication failure, including platform key isolation (keys issued on the global and China platforms are independent, and mixing them returns 401); 403 permission errors (API not open to the account, IP not in an organization allowlist); 429 rate limits and insufficient-quota signals; 500/503/504 server errors. 403 is mapped to the key-rejected message for consistency with the existing adapter convention, acknowledging that its documented causes also include IP-allowlist rejections that reconnecting will not fix. Source: [Common Error Codes](https://platform.kimi.ai/docs/api/errors.md).
- Unlike DeepSeek, the Moonshot balance response provides no explicit sufficiency flag; the sufficiency signal is derived from the documented boundary that an available balance at or below zero blocks inference calls. This is the one derivation the adapters perform.
- The response carries no currency field; the display currency is a per-platform constant taken from each platform's documented unit (USD global, CNY China).
- Balance figures are rendered in full exact decimal form: no rounding, thousand grouping, or currency conversion; a negative cash balance renders with the minus sign before the currency symbol. These are display defaults chosen for consistency with the existing DeepSeek balance presentation, which already established the `Insufficient balance` pill text and the `Sufficient for API calls:` modal line.
- The provider display names in failure messages (`Moonshot AI`, `Moonshot AI (China)`) match the OpenCode provider catalog names so the connect guidance points at the correct provider. OpenCode connects a Moonshot provider through `opencode auth login` by pasting an API key; an environment-provided `MOONSHOT_API_KEY` is supported as an active connection. Sources: [Use Kimi Models in OpenCode](https://platform.kimi.ai/docs/guide/open-code.md), models.dev catalog.
- OpenCode exposes the active provider credential and provider identity to the server-side plugin at retrieval time, without passing raw credential material to the GUI, as the existing adapters already rely on.
- The plugin interface is English, matching the existing fixed pill and modal copy. The existing loaded modal title `Subscription status` and failed/stale titles remain unchanged in this feature; Moonshot supplies no subscription name, so no modal title override is introduced.
- Live verification requires a valid prepaid key for each platform and is performed only when one is available; automated tests use simulated responses and require no live credentials.
- The adapters are shipped as part of the main plugin package and registered in its production catalog, as required by the foundation feature. No external adapter loading or new runtime dependencies are introduced unless required by the plan and justified there.
