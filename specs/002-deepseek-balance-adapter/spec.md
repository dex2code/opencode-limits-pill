# Feature Specification: DeepSeek Balance Adapter

**Feature Branch**: `002-deepseek-balance-adapter`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Делаем первый продакшн-адаптер к коммерческой deepseek. Нужно изучить детали подписки deepseek и предложить чем для этой подписки будет заполняться pill и модальное окно."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the DeepSeek balance in the pill (Priority: P1)

A user works in an OpenCode Desktop session whose selected model belongs to the official DeepSeek provider. After the existing retrieving state, the pill shows the account's available prepaid balance instead of a quota percentage. If DeepSeek reports that the balance is not sufficient for API calls, the pill calls that out explicitly. Providers other than DeepSeek remain hidden.

**Why this priority**: This is the first production adapter and the primary user value: a compact, always-visible answer to "how much DeepSeek API balance do I have left?" using real account data.

**Independent Test**: Register the production DeepSeek adapter with simulated DeepSeek balance responses covering sufficient and insufficient balances in USD, CNY, and multiple currencies. Select a DeepSeek model and verify the pill text for each response, the insufficient-balance label, and hiding for non-DeepSeek providers. No real credentials or network calls are required for the automated test.

**Acceptance Scenarios**:

1. **Given** an active model whose provider is the official DeepSeek provider and a successful balance response with one USD entry of `"110.00"` marked sufficient, **When** the retrieval completes, **Then** the pill shows `$110.00`.
2. **Given** the same conditions with one CNY entry of `"50.00"` marked sufficient, **When** the retrieval completes, **Then** the pill shows `¥50.00`.
3. **Given** a successful response with CNY `"50.00"` followed by USD `"110.00"`, both marked sufficient, **When** the retrieval completes, **Then** the pill shows `¥50.00 · $110.00` in response order.
4. **Given** a successful response marked not sufficient for API calls, **When** the retrieval completes, **Then** the pill shows `Insufficient balance` in the loaded state, not the failed state.
5. **Given** an active model from any other provider, including another provider that offers a model named DeepSeek, **When** the session is selected, **Then** no pill is shown and no DeepSeek request is made.
6. **Given** a loaded DeepSeek balance, **When** a periodic refresh returns a new balance, **Then** the pill replaces the old total with the new total.
7. **Given** a loaded DeepSeek balance, **When** a periodic refresh fails, **Then** the existing stale behavior keeps the last successful balance in the pill and exposes the error reason in the modal.

---

### User Story 2 - Review the balance breakdown in the modal (Priority: P2)

A user activates the loaded or stale DeepSeek pill to see the full account balance picture: total, granted, and topped-up amounts for every reported currency, plus whether DeepSeek considers the balance sufficient for API calls. The modal also explains failures in terms the user can act on.

**Why this priority**: The pill can only show a total. DeepSeek separates granted and topped-up funds and may report more than one currency; users need the breakdown to understand what is available and why calls may be blocked.

**Independent Test**: With simulated DeepSeek responses, activate the pill in loaded, insufficient, stale, and failed states and verify the exact labels, amounts, currency order, availability line, refresh updates, and safe error messages.

**Acceptance Scenarios**:

1. **Given** a loaded USD balance with total `"110.00"`, granted `"10.00"`, topped-up `"100.00"`, and sufficient for API calls, **When** the user opens the modal, **Then** it shows:
   ```text
   USD
   Total balance: $110.00
   Granted balance: $10.00
   Topped-up balance: $100.00

   Sufficient for API calls: Yes
   ```
2. **Given** a loaded response marked not sufficient, **When** the user opens the modal, **Then** the balance values are shown as reported and the final line reads `Sufficient for API calls: No`.
3. **Given** a response with CNY `"50.00"` then USD `"110.00"`, **When** the user opens the modal, **Then** each currency has its own labelled block in response order, separated by one blank line, followed by one blank line and a single `Sufficient for API calls:` line.
4. **Given** a stale DeepSeek balance, **When** the user opens the modal, **Then** the last successful breakdown remains visible together with the refresh error reason and the existing last-successful-update note.
5. **Given** an open DeepSeek modal, **When** a refresh succeeds for the same model, **Then** the modal updates to the new breakdown without closing.
6. **Given** a DeepSeek request fails, **When** the user opens the failed modal, **Then** it shows the applicable actionable error reason from the failures story instead of a blank body or raw provider output.

---

### User Story 3 - Use DeepSeek credentials safely and diagnose failures (Priority: P3)

The adapter uses the DeepSeek credential already configured for the active DeepSeek provider in OpenCode and never asks for a second plugin-specific key. Missing, rejected, rate-limited, timed-out, and malformed responses become clear, safe error reasons; secrets and raw provider payloads never reach the UI or logs.

**Why this priority**: A live adapter handles private credentials and unreliable external responses. Safe, actionable failures are required before the adapter is safe to ship.

**Independent Test**: With a credential double and simulated responses for missing credentials, HTTP 401/403, 402, 429, 5xx, timeout, network failure, and malformed bodies, verify the exact error reason, the existing failed/stale transitions, and the absence of credential material or raw response text in every user-visible and logged output.

**Acceptance Scenarios**:

1. **Given** a DeepSeek credential is configured for the active DeepSeek provider in OpenCode, **When** the balance is retrieved, **Then** the adapter uses that active credential without additional plugin configuration.
2. **Given** no DeepSeek credential can be resolved for the active provider, **When** retrieval runs, **Then** the pill follows the existing first-retrieval failure behavior and the modal shows `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.`
3. **Given** DeepSeek responds with HTTP 401 or 403, **When** retrieval fails, **Then** the modal shows `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.`
4. **Given** DeepSeek responds with HTTP 402, **When** retrieval fails, **Then** the modal shows `DeepSeek reports insufficient balance.`
5. **Given** DeepSeek responds with HTTP 429, **When** retrieval fails, **Then** the modal shows `DeepSeek rate limit reached. Try again later.`
6. **Given** the request times out after 10 seconds, cannot reach the service, or receives HTTP 5xx, **When** retrieval fails, **Then** the modal shows `DeepSeek is temporarily unavailable. Try again later.`
7. **Given** DeepSeek returns malformed or incomplete balance data, **When** retrieval fails, **Then** the modal shows `DeepSeek returned an unexpected balance response.` (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a non-JSON HTTP 200 body now shows `DeepSeek returned a response that was not valid JSON.` (`deepseek.invalid_json`); an HTTP status outside the recognized set but within 100–599 shows `DeepSeek returned unexpected HTTP status N.` (`deepseek.unexpected_status`).)
8. **Given** any failure or success, **When** the pill, modal, and diagnostics are inspected, **Then** the API key, authorization header, raw response body, and other credential material are absent.
9. **Given** the active DeepSeek credential changes, **When** the next retrieval runs, **Then** the adapter uses the newly active credential.

---

### Edge Cases

- DeepSeek returns no balance entries, a missing required field, a malformed amount, a negative amount, an invalid currency code, or duplicate currency entries. The plugin MUST treat the response as malformed, show `Failed to get data!`, and show `DeepSeek returned an unexpected balance response.` in the modal.
- DeepSeek reports balance sufficient for API calls with a `"0.00"` total, or not sufficient with a positive total. The plugin MUST show the values exactly as reported and rely on the returned sufficiency flag rather than inferring availability from the amount.
- The total balance differs from granted plus topped-up. The plugin MUST show all three values as reported and MUST NOT recalculate or replace any of them.
- An amount has more than two fractional digits or trailing zeros. The plugin MUST preserve the reported decimal string without rounding or reformatting numeric precision.
- DeepSeek returns a currency other than CNY or USD in a well-formed three-letter code. The plugin MUST display it with the code prefix (for example, `EUR 12.00`) rather than dropping the entry or failing.
- A balance or currency list is long enough to overflow the pill. Existing one-line truncation and composer geometry rules apply; the complete breakdown remains available in the modal.
- The user switches sessions, models, or providers before the response arrives. Existing stateless and late-response-discard rules apply; no previous balance is shown for the new target.
- The active credential is removed while DeepSeek is selected. The next retrieval fails with the missing-key reason; a previously loaded balance follows the existing stale rules.
- The provider is configured with a custom endpoint or proxy. Only the official DeepSeek provider balance is supported; the adapter does not read or call custom balance endpoints.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plugin MUST ship a built-in production adapter for the official DeepSeek provider identifier `deepseek`, registered in the production provider catalog, so selecting any model from that provider activates the existing pill lifecycle.
- **FR-002**: The adapter MUST retrieve the DeepSeek account balance using the active credential configured for the DeepSeek provider in OpenCode, including an environment-provided key when that is the active connection. It MUST NOT require a separate plugin key or plugin-specific credential setting.
- **FR-003**: Each retrieval MUST fetch current balance data from DeepSeek's official account balance service. The adapter MUST NOT return a persistent cached balance, MUST honor cancellation, and MUST time out after 10 seconds so the pill cannot remain in the retrieving state indefinitely.
- **FR-004**: A successful response consists of an availability flag indicating whether the balance is sufficient for API calls and one or more balance entries. Each balance entry provides a currency code, total balance, granted balance, and topped-up balance. The adapter MUST display these values as reported and MUST NOT derive totals, infer missing values, or perform currency conversion.
- **FR-005**: When the balance is sufficient for API calls, the pill MUST show each reported currency's total balance in the order returned by DeepSeek, joined by ` · `. USD MUST use the `$` prefix, CNY MUST use the `¥` prefix, and any other valid three-letter currency code MUST use `<CODE> ` as its prefix. The amount text MUST preserve DeepSeek's reported decimal digits without rounding.
- **FR-006**: When DeepSeek reports that the balance is not sufficient for API calls, the pill MUST show exactly `Insufficient balance` in the loaded state, must remain openable, and MUST NOT be treated as a failed retrieval.
- **FR-007**: In the loaded state, the modal MUST show, for each currency in response order, a block with the currency code heading and the exact labels `Total balance:`, `Granted balance:`, and `Topped-up balance:`, each followed by the currency-formatted amount. Currency blocks MUST be separated by one blank line. After one blank line following the last block, the modal MUST show exactly one line `Sufficient for API calls: Yes` or `Sufficient for API calls: No`.
- **FR-008**: The modal and pill MUST show all reported currencies; no currency entry may be dropped. Duplicate currency codes in one response MUST be treated as an unexpected response. A missing or empty balance list, missing required field, malformed or negative amount, or currency code that is not a valid three-letter code MUST be treated as a failed retrieval, not a loaded state.
- **FR-009**: The adapter MUST use only the active DeepSeek credential resolved for the current provider connection and MUST apply a credential change no later than the next retrieval. It MUST NOT persist the credential, copy it into plugin settings, or expose it to the GUI.
- **FR-010**: When no DeepSeek credential can be resolved, the retrieval MUST fail with the action-guiding message `DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.`
- **FR-011**: When DeepSeek rejects the credential with HTTP 401 or 403, the retrieval MUST fail with `DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.`
- **FR-012**: When DeepSeek responds with HTTP 402, the retrieval MUST fail with `DeepSeek reports insufficient balance.`
- **FR-013**: When DeepSeek responds with HTTP 429, the retrieval MUST fail with `DeepSeek rate limit reached. Try again later.`
- **FR-014**: When the request times out, cannot reach DeepSeek, or receives HTTP 5xx, the retrieval MUST fail with `DeepSeek is temporarily unavailable. Try again later.`
- **FR-015**: When DeepSeek returns malformed or incomplete balance data, the retrieval MUST fail with `DeepSeek returned an unexpected balance response.` (Amended 2026-12-18 by [spec 010](../010-provider-failure-reasons/spec.md): a body that fails JSON parsing MUST fail with `DeepSeek returned a response that was not valid JSON.`; an HTTP status outside the recognized set but within 100–599 MUST fail with `DeepSeek returned unexpected HTTP status N.`; a status outside 100–599 falls back to this frozen text. DeepSeek has no envelope code, so no code-bearing reason exists.)
- **FR-016**: No pill text, modal text, error reason, or diagnostic output may contain the API key, authorization header, raw DeepSeek response body, or other credential material. Error reasons MUST be limited to the safe messages defined by these requirements or the existing generic fallback.
- **FR-017**: All existing pill, modal, refresh, stale, retry, settings, focus, isolation, and lifecycle behavior from the foundation feature MUST apply unchanged to DeepSeek, including showing `Failed to get data!` on first-retrieval failures, preserving the last successful balance while stale, and clearing stale on recovery.
- **FR-018**: Only the official `deepseek` provider identifier activates this adapter. Other provider identifiers, including other providers that serve DeepSeek models or custom endpoints under another provider, MUST remain without a pill unless they have their own adapter.
- **FR-019**: The adapter MUST NOT present invented subscription-plan concepts for DeepSeek: no percentage remaining, spend period, quota reset or renewal time, remaining token quota, concurrency limit, historical usage, or top-up action.
- **FR-020**: The existing generic pill and modal titles, labels, refresh setting, and focus behavior MUST remain unchanged by this feature.

### Key Entities

- **DeepSeek Balance Entry**: One reported currency's balance, consisting of a three-letter currency code, total balance, granted balance, and topped-up balance, plus the response-level flag describing whether the balance is sufficient for API calls.
- **DeepSeek Balance Snapshot**: The normalized display text derived from one successful balance response: compact pill text, full modal breakdown text, and the time of the last successful update managed by the existing status lifecycle.
- **DeepSeek Credential**: The API key configured as the active connection for the DeepSeek provider in OpenCode. It is used only for retrieval and is never displayed, persisted by the plugin, or sent to the GUI.
- **DeepSeek Provider Target**: An active session model whose provider identifier is exactly `deepseek`; it selects this adapter and participates in the existing target isolation rules.
- **Balance Failure**: A safe, actionable explanation for a missing credential, rejected credential, insufficient-balance HTTP error, rate limit, timeout or unavailability, or malformed response.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of successful balance fixtures covering USD, CNY, multiple currencies, and the fallback currency-code format, the pill text matches the required total balance format exactly; in 0% of DeepSeek displays does the plugin show a percentage, reset time, renewal date, or token quota.
- **SC-002**: In 100% of successful balance fixtures, the modal breakdown matches the required currency order, labels, formatted amounts, blank-line layout, and `Sufficient for API calls: Yes/No` line exactly.
- **SC-003**: In 100% of responses marked not sufficient for API calls, the pill shows `Insufficient balance` in the loaded state, the pill remains openable, and the modal shows the reported balances and `Sufficient for API calls: No`; 0% of these responses are misreported as failed retrievals.
- **SC-004**: In 100% of missing-credential, 401/403, 402, 429, 5xx, timeout, network-failure, and malformed-response tests, the retrieval fails with the specified message, the existing failed or stale presentation is used, and no API key, authorization header, raw response body, or credential material appears in any captured UI or log output.
- **SC-005**: In 100% of credential tests, the adapter uses the active DeepSeek credential without plugin-specific credential configuration, and a credential change is reflected by the next retrieval.
- **SC-006**: In 100% of non-DeepSeek provider tests, including providers serving models named DeepSeek, the pill is hidden and zero DeepSeek balance requests are initiated.
- **SC-007**: A request that never receives a response stops blocking after 10 seconds and the pill leaves the retrieving state within 11 seconds of retrieval start.
- **SC-008**: All existing foundation automated tests continue to pass unchanged, and 100% of DeepSeek refresh, stale, retry, switch, and focus scenarios follow the existing lifecycle behavior.

### Out of Scope

- Free DeepSeek chat app accounts, consumer subscriptions, or any DeepSeek service other than the commercial DeepSeek API platform account.
- Custom or third-party providers that proxy DeepSeek models, custom balance endpoints, or provider identifiers other than the official `deepseek`.
- Historical usage, spend analytics, per-request cost, pricing tables, peak/off-peak pricing, concurrency-limit display, token quotas, and rate-limit dashboards.
- Reset, renewal, or expiry timestamps for granted balance, promotional grants, or account balance; DeepSeek's balance response does not provide those.
- Top-up, billing, API-key management, or other account actions inside the plugin.
- Renaming generic pill or modal titles, changing refresh settings, changing focus behavior, or redesigning pill/modal layout.
- Persistent caching of DeepSeek balances or sharing balance data across sessions, models, or providers.

## Assumptions

- "Commercial DeepSeek" means the prepaid pay-as-you-go DeepSeek Open Platform API account. Official documentation describes topping up a balance, deducting usage from granted then topped-up balance, and retrieving the current balance; it exposes no subscription plan, usage percentage, quota reset window, or billing-cycle renewal. Sources: [DeepSeek Open Platform Terms of Service](https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html) §6.1–6.2, [Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/) "Deduction Rules".
- The official DeepSeek account balance service returns whether the balance is sufficient for API calls and a list of balance entries with currency (`CNY` or `USD`), total balance, granted balance (non-expired granted funds), and topped-up balance. Source: [Get User Balance](https://api-docs.deepseek.com/api/get-user-balance).
- The balance figures are decimal strings; `total_balance` includes both granted and topped-up balance. The adapter preserves the reported strings instead of recomputing or rounding them. Source: [Get User Balance](https://api-docs.deepseek.com/api/get-user-balance), [Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/) "Deduction Rules".
- DeepSeek API authentication uses an API key configured for the provider; OpenCode's official DeepSeek integration uses the `deepseek` provider and an API key entered through its provider connection flow. Source: [Integrate with OpenCode](https://api-docs.deepseek.com/quick_start/agent_integrations/opencode/).
- DeepSeek's documented HTTP error meanings are: 401 authentication failure, 402 insufficient balance, 429 rate limit reached, and 5xx service errors; the adapter maps these to the safe messages defined above. Source: [Error Codes](https://api-docs.deepseek.com/quick_start/error_codes/).
- OpenCode exposes the active DeepSeek provider credential and provider identity to the server-side plugin at retrieval time, without passing raw credential material to the GUI. If the platform cannot provide the active credential, credential-based retrieval is blocked at that integration boundary.
- The official balance endpoint is accessible with the DeepSeek API key and is not subject to a separate plugin sign-in. No live DeepSeek credential is required for automated tests; manual live verification is performed only when a valid credential is available.
- DeepSeek's balance response can include more than one currency entry; the adapter displays all entries in response order. When a new currency code appears in a valid three-letter format, the code prefix is used so the entry is still readable.
- The plugin interface is English, matching the existing fixed pill and modal copy. The existing loaded modal title `Subscription status` and failed/stale titles remain unchanged in this feature.
- Adding the adapter does not change the existing adapter contract beyond what is needed for retrieval, and it requires no changes to target tracking, pill rendering, modal rendering, refresh scheduling, settings, or focus behavior; any needed credential access is an internal server-side dependency of the adapter.
- The adapter is shipped as part of the main plugin package and registered in its production catalog, as required by the foundation feature. No external adapter loading or new runtime dependencies are introduced unless required by the plan and justified there.
