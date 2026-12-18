# Feature Specification: Provider Failure Reasons

**Feature Branch**: `010-provider-failure-reasons`

**Created**: 2026-12-18

**Status**: Draft

**Input**: User description: "Refine provider failure reasons shown in the details dialog (feature 009). Problem: all supported provider adapters (zai-coding-plan, moonshotai, moonshotai-cn, deepseek) collapse at least three distinct failure causes into one catch-all failure kind `unexpectedResponse` ('… returned an unexpected balance/usage response.'): (a) an HTTP status outside the recognized set, (b) a non-JSON response body, (c) a provider-reported error inside HTTP 200 (envelope code). Desired outcome: split the catch-all into distinct safe failure kinds with exact user-facing messages — provider-reported error code inside HTTP 200 (zai-coding-plan yes, moonshot both yes, deepseek n/a — no envelope code); response body not valid JSON (all); HTTP status outside the recognized set (all); HTTP 200 + valid JSON with malformed structure stays as-is (frozen text). Hard constraints: safety unchanged — never surface credentials, headers, response bodies, or the provider's `msg` field; only validated numeric values (HTTP status, envelope code) may be interpolated, and a non-numeric or out-of-range code falls back to the frozen malformed-structure message; pill labels and states unchanged, failure codes keep the `<providerID>.<kind>` shape with new stable suffixes; structural-anomaly texts stay verbatim per specs 002/003/004; no server-side logging changes. Suggested rollout order: zai-coding-plan → moonshot both platforms → deepseek. Out of scope: pill/i18n changes, dialog structure changes, retry/timeout behavior, new provider adapters." (Received with a minor shell-quoting artifact around the pill-label constraint; reproduced per evident intent.)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the error code the provider reported (Priority: P1)

A user whose Z.AI Coding Plan usage request or Moonshot balance request fails inside an otherwise successful HTTP 200 response currently sees only "returned an unexpected usage/balance response". The provider actually reported a machine-readable error code in that response body, and today that number is discarded. After this feature, the details dialog states the reported code: the user can tell a provider-side refusal (for example a quota or permission error) apart from a response shape the adapter does not recognize, and can quote or search the exact code when asking for help.

**Why this priority**: The provider-reported code is the single most informative datum available at failure time and is currently lost entirely — for Moonshot no non-zero envelope code ever reaches the user. It directly answers "did the provider refuse me, and with what code?"

**Independent Test**: With simulated HTTP 200 JSON responses carrying numeric non-success envelope codes for Z.AI, Moonshot AI (global), and Moonshot AI (China), verify the dialog shows the exact code-bearing message with the reported number, the dedicated documented causes keep their existing messages, and missing, non-numeric, or out-of-range codes keep the frozen structural message.

**Acceptance Scenarios**:

1. **Given** Z.AI responds HTTP 200 with valid JSON whose envelope reports failure code `1234` — not a recognized dedicated code and not the documented success code, **When** retrieval fails, **Then** the dialog shows `Z.AI reported error code 1234 for the usage request.`
2. **Given** the Moonshot AI (global) platform responds HTTP 200 with valid JSON whose envelope reports code `7`, **When** retrieval fails, **Then** the dialog shows `Moonshot AI reported error code 7 for the balance request.`
3. **Given** the Moonshot AI (China) platform responds HTTP 200 with valid JSON whose envelope reports code `7`, **When** retrieval fails, **Then** the dialog shows `Moonshot AI (China) reported error code 7 for the balance request.`
4. **Given** Z.AI reports one of its documented dedicated codes (key rejection, plan-less key), **When** retrieval fails, **Then** the existing dedicated messages are shown unchanged, not the generic code-bearing message.
5. **Given** any failure above, **When** the pill is inspected, **Then** the failed pill still shows exactly `Failed to get data!` with unchanged states and transitions.

---

### User Story 2 - Distinguish responses that were not JSON (Priority: P2)

A user behind a captive portal, proxy, or misconfigured network currently sees the same generic unexpected-response message for every failure, even when the provider service answered correctly but an intermediary replaced the answer with an HTML error page. After this feature, a HTTP 200 (or other recognized-status) response whose body cannot be parsed as JSON produces its own explicit reason, so the user knows the answer arrived but was not the expected data format.

**Why this priority**: This is the second most common real-world cause (interceptors, proxies, outage landing pages) and is trivially distinguishable at parse time; it covers all supported providers.

**Independent Test**: With simulated HTTP 200 responses returning empty, HTML, and plain-text bodies for each provider, verify the dialog shows the provider's exact non-JSON message, with no body fragments or provider text in the message.

**Acceptance Scenarios**:

1. **Given** the Z.AI usage service responds HTTP 200 with an HTML document, **When** retrieval fails, **Then** the dialog shows `Z.AI returned a response that was not valid JSON.`
2. **Given** the Moonshot AI (global) balance service responds HTTP 200 with an empty body, **When** retrieval fails, **Then** the dialog shows `Moonshot AI returned a response that was not valid JSON.`
3. **Given** the Moonshot AI (China) balance service responds HTTP 200 with a plain-text notice, **When** retrieval fails, **Then** the dialog shows `Moonshot AI (China) returned a response that was not valid JSON.`
4. **Given** the DeepSeek balance service responds HTTP 200 with an HTML document, **When** retrieval fails, **Then** the dialog shows `DeepSeek returned a response that was not valid JSON.`

---

### User Story 3 - See the unexpected HTTP status (Priority: P3)

A user whose provider request is answered with an HTTP status the adapter does not specifically recognize — a redirect, a gateway's custom status, an unusual client error — currently sees the generic unexpected-response message. After this feature, the dialog states the actual status number, so the user can tell an interception or misconfigured gateway (3xx, unusual 4xx/5xx-adjacent codes) from a data problem, and support can identify the intermediary from the number alone.

**Why this priority**: Lowest frequency of the three causes, but the status number is the fastest pointer to the responsible intermediary; still independently valuable for every provider.

**Independent Test**: With simulated responses carrying statuses outside each provider's recognized set but inside the valid HTTP range, verify the dialog shows the exact status message with the number, and that recognized statuses keep their existing dedicated messages.

**Acceptance Scenarios**:

1. **Given** DeepSeek responds with HTTP status `404`, **When** retrieval fails, **Then** the dialog shows `DeepSeek returned unexpected HTTP status 404.`
2. **Given** Z.AI responds with HTTP status `302`, **When** retrieval fails, **Then** the dialog shows `Z.AI returned unexpected HTTP status 302.`
3. **Given** the Moonshot AI (China) platform responds with HTTP status `418`, **When** retrieval fails, **Then** the dialog shows `Moonshot AI (China) returned unexpected HTTP status 418.`
4. **Given** any provider responds with a recognized status (for example 401, 429, or a 5xx code), **When** retrieval fails, **Then** the existing dedicated messages are shown unchanged, not the status message.

---

### Edge Cases

- The envelope code is reported as a string (`"1000"` for Z.AI, `"2"` for Moonshot), a boolean, null, or a fractional number. The value is not a validated number, so the plugin MUST fall back to the frozen structural-anomaly message and MUST NOT interpolate the value.
- The envelope code is negative or larger than the accepted range (see Assumptions). The plugin MUST fall back to the frozen structural-anomaly message.
- Z.AI reports the documented success code (`200`) in a failed envelope (`success` false, or success flag true with unusable window data). A success code is not an error code; the plugin MUST show the frozen structural-anomaly message, not "error code 200".
- Moonshot reports code `0` with missing or unusable balance figures. Code `0` is the success code; the plugin MUST show the frozen structural-anomaly message.
- The HTTP 200 body is empty, whitespace-only, HTML, or plain text. JSON parsing fails, so the provider's non-JSON message is shown; no body content is surfaced.
- The HTTP 200 body is valid JSON but not an object (an array, string, or number), or an object violating the documented shape. This is a structural anomaly; the frozen structural-anomaly text stays verbatim.
- The HTTP status is inside the valid HTTP range but outside the provider's recognized set (for example `203`, `302`, `418`, `451`). The status message with the number is shown.
- The transport reports a status outside the valid HTTP range (below 100 or above 599, for example `999` or `600`). The value is not a validated status; the plugin MUST fall back to the frozen structural-anomaly message.
- DeepSeek reports a body containing a `code` field. DeepSeek documents no envelope error code for the balance endpoint, so no code-bearing reason exists for DeepSeek; the body is validated only against its documented shape.
- Any new reason occurs during a periodic refresh while a previous success is displayed. The existing stale rules apply unchanged: the pill keeps the last successful text, and the dialog shows the new reason alongside the refresh error and last-successful-update note.
- An adversarial response embeds key material, headers, or provider-supplied text in its body, code field, or `msg` field. No such content may appear in any user-visible message; only validated integers are ever interpolated.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When the Z.AI usage request receives HTTP 200 with a parseable JSON body whose envelope reports a validated numeric failure code that is neither a recognized dedicated code nor the documented success code, the retrieval MUST fail with exactly `Z.AI reported error code N for the usage request.` where `N` is the reported code.
- **FR-002**: The recognized dedicated Z.AI envelope codes MUST keep precedence and their existing messages: the key-rejection code shows the existing key-rejected message and the plan-less-key code shows the existing no-plan message. The documented Z.AI success code MUST NOT be rendered as an error code: a failed or structurally invalid envelope carrying the success code falls back to the frozen structural-anomaly message.
- **FR-003**: When a Moonshot balance request receives HTTP 200 with a parseable JSON body whose envelope reports a validated numeric code other than the documented success code, the retrieval MUST fail with exactly `Moonshot AI reported error code N for the balance request.` (global) or `Moonshot AI (China) reported error code N for the balance request.` (China) where `N` is the reported code.
- **FR-004**: The documented Moonshot success code (`0`) MUST NOT be rendered as an error code; a response carrying it with missing or unusable figures falls back to the frozen structural-anomaly message.
- **FR-005**: An envelope code MUST be interpolated only when it is an integer inside the accepted range defined in Assumptions. A missing, non-numeric, non-integer, negative, or out-of-range code MUST fall back to the frozen structural-anomaly message; the value MUST NOT be interpolated in any form.
- **FR-006**: When a response body on a recognized success status cannot be parsed as JSON — including an empty or whitespace-only body — the retrieval MUST fail with exactly `Z.AI returned a response that was not valid JSON.`, `Moonshot AI returned a response that was not valid JSON.`, `Moonshot AI (China) returned a response that was not valid JSON.`, or `DeepSeek returned a response that was not valid JSON.`, per provider.
- **FR-007**: When the HTTP status is inside the valid HTTP range but outside the provider's recognized set — `{200, 401, 403, 429, 500–599}` for Z.AI and Moonshot, additionally including `402` for DeepSeek — the retrieval MUST fail with exactly `Z.AI returned unexpected HTTP status N.`, `Moonshot AI returned unexpected HTTP status N.`, `Moonshot AI (China) returned unexpected HTTP status N.`, or `DeepSeek returned unexpected HTTP status N.` where `N` is the status.
- **FR-008**: An HTTP status MUST be interpolated only when it is an integer between 100 and 599 inclusive. Any other status MUST fall back to the frozen structural-anomaly message.
- **FR-009**: Structural anomalies — HTTP 200 with valid JSON whose content violates the provider's documented shape — MUST keep the frozen texts verbatim: `Z.AI returned an unexpected usage response.`, `Moonshot AI returned an unexpected balance response.`, `Moonshot AI (China) returned an unexpected balance response.`, and `DeepSeek returned an unexpected balance response.`
- **FR-010**: Each new reason MUST have a stable failure code in the existing `<providerID>.<kind>` shape, added without renaming or removing any existing code: `zai-coding-plan.provider_error_code`, `zai-coding-plan.invalid_json`, `zai-coding-plan.unexpected_status`; `moonshotai.provider_error_code`, `moonshotai.invalid_json`, `moonshotai.unexpected_status` and the same three suffixes under `moonshotai-cn`; `deepseek.invalid_json`, `deepseek.unexpected_status`.
- **FR-011**: Safety MUST be unchanged: every new message is fixed safe English; only validated integers (HTTP status, envelope code) may be interpolated; credentials, authorization headers, raw response bodies, the provider's `msg` field, and any provider-supplied text MUST NOT appear in any user-visible message or diagnostic output.
- **FR-012**: Pill behavior MUST be unchanged: labels, states, transitions, stale preservation, and the `Failed to get data!` label stay exactly as today; new reasons appear only as the failure reason in the details dialog and follow the existing failed/stale presentation rules.
- **FR-013**: All other failure kinds MUST be unchanged: credential missing, credential rejected, rate limited, unavailable (timeout, network failure, HTTP 5xx), DeepSeek insufficient balance, and Z.AI no-plan keep their exact messages, codes, and triggering behavior.
- **FR-014**: Every new reason for every applicable provider, including the validation fallbacks of FR-005 and FR-008, MUST have automated coverage asserting the exact user-visible message and stable code; at feature end the documented-failure coverage gap count remains zero, extending the coverage requirement of spec 008.
- **FR-015**: The affected documentation MUST be amended in the same change so no documented text contradicts shipped behavior: spec 002 (DeepSeek), spec 003 (Z.AI, including its unrecognized-failure-code edge case), spec 004 (Moonshot, including its FR-015/FR-017 catch-all wording), and the frozen failure vocabulary in the 008 frozen contracts. The frozen structural-anomaly texts themselves stay verbatim.

### Key Entities *(include if feature involves data)*

- **Failure Reason**: One provider-specific failure category: a fixed safe user-facing message and a stable `<providerID>.<kind>` code. Existing reasons are preserved; this feature adds three per provider where applicable.
- **Validated Numeric Parameter**: The only interpolable content in a failure message: an HTTP status or an envelope code that is an integer inside its documented accepted range. Anything else forces the frozen structural-anomaly reason.
- **Envelope Error Code**: The machine-readable error code a provider reports inside an HTTP 200 JSON response. Exists for Z.AI and Moonshot; DeepSeek documents none, so no code-bearing reason exists for it.
- **Recognized HTTP Status Set**: The per-provider statuses with dedicated causes (success, credential rejected, rate limited, unavailable, and DeepSeek's insufficient balance); every other valid status is reported by number.
- **Structural Anomaly**: An HTTP 200 response with valid JSON that violates the provider's documented shape; its four frozen texts are unchanged by this feature.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of simulated HTTP 200 JSON fixtures carrying validated non-success envelope codes, the dialog shows the exact code-bearing message with the reported number for Z.AI, Moonshot AI, and Moonshot AI (China); in 0% of DeepSeek fixtures does a code-bearing message appear. In 0% of these fixtures does any body content, provider `msg`, or credential material appear.
- **SC-002**: In 100% of non-JSON body fixtures (empty, whitespace, HTML, plain text) per provider, the dialog shows that provider's exact non-JSON message; in 0% of fixtures does any body fragment appear in user-visible output.
- **SC-003**: In 100% of fixtures with a status outside the recognized set but within 100–599, the dialog shows the exact status message with the number; in 100% of fixtures with a status outside 100–599 the frozen structural-anomaly message is shown instead.
- **SC-004**: In 100% of existing dedicated-cause and structural-anomaly fixtures, the message and code are byte-identical to the current release — zero regressions in any frozen text.
- **SC-005**: In 100% of adversarial fixtures (string, fractional, negative, or oversized codes; bodies embedding key material or provider `msg`), no key material, header, raw body, or provider-supplied text appears in any user-visible message, and no non-validated value is ever interpolated.
- **SC-006**: In 100% of failure fixtures, the pill shows `Failed to get data!` with unchanged states and transitions; zero pill-label or state changes are attributable to this feature.
- **SC-007**: After the feature, every documented failure condition per provider — including the three new causes where applicable and both validation fallbacks — has automated coverage asserting the exact message and stable code; the coverage gap count is zero.

### Out of Scope

- Pill label or state changes and any i18n/localization of messages.
- Details-dialog structure, layout, titles, focus, activation, or close behavior.
- Retry, timeout, scheduling, and caching behavior; transport behavior of any provider.
- New provider adapters or provider identifiers; server-side logging changes.
- Renaming, removing, or rewording any existing failure code or message, or surfacing provider-supplied text such as `msg`.

## Assumptions

- Final wording is settled here from the draft texts: `<Provider>` renders as the display name already used in each provider's existing messages — `Z.AI`, `Moonshot AI`, `Moonshot AI (China)`, `DeepSeek` — so the new messages match the established prefixes.
- New stable code suffixes are `provider_error_code`, `invalid_json`, and `unexpected_status`, matching the existing snake_case vocabulary (for example `moonshotai-cn.provider_error_code`, `deepseek.invalid_json`). Alternatives were considered and rejected as less consistent with the existing codes.
- The accepted envelope-code range is integers 0 through 999999 inclusive; anything outside (including negatives) falls back to the frozen structural-anomaly text. Chosen to bound interpolable content while comfortably containing all documented provider codes.
- The accepted HTTP status range is integers 100 through 599 inclusive, matching the HTTP status-code classes defined in RFC 9110, section 15 (https://www.rfc-editor.org/rfc/rfc9110#section-15). Values below 100 or above 599 are not valid statuses and fall back.
- Precedence among causes: dedicated recognized causes keep precedence over all new reasons; for HTTP 200, JSON parseability is determined before structure validation, and a validated non-success envelope code takes precedence over structural anomalies.
- The Z.AI documented success code is `200` and the Moonshot success code is `0`; neither is ever rendered as an error code.
- DeepSeek documents no envelope error code for the balance endpoint, so the code-bearing reason does not exist for it; only the non-JSON and unexpected-status reasons apply, per the feature's applicability table.
- Each provider's change is independent: Z.AI first as the reference implementation, then both Moonshot platforms, then DeepSeek; partial adoption keeps user-visible behavior consistent because every new reason stands alone.
- Specs 002, 003, 004, and the 008 frozen contracts are amended in the same change; spec 003's unrecognized-failure-code edge case and spec 004's catch-all wording are superseded only for the three new causes and remain authoritative for structural anomalies.
- The feature description labels this work "feature 009"; the spec directory is numbered 010 because directories 001–009 already exist. This is directory numbering only — no semantic relation to spec 009 (OpenCode 2.6.2 compatibility).
