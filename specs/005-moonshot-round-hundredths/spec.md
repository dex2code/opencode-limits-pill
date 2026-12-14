# Feature Specification: Moonshot Balance Rounded to Hundredths

**Feature Branch**: `005-moonshot-round-hundredths`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Для провайдера moonshot и moonshot-cn нужно сделать округление до сотых (2.123456 -> 2.12) согласно арифметическим правилам. Округление должно быть и в пилюле и в модальном окне."

## Clarifications

### Session 2026-12-14

- Q: Когда репортнутый доступный баланс больше нуля, но после округления отображается как `$0.00` (например, `0.004`) — считать баланс достаточным или включать поведение недостаточного баланса? → A: Вердикт по отображённому округлённому значению: `0.004` → `$0.00` и `Insufficient balance` / `Sufficient for API calls: No`. Отображённый `0.00` всегда трактуется как недостаточный баланс; вердикт считается от округлённого доступного баланса, не от репортнутого.
- Q: Как отображать суммы, у которых после округления остаются незначащие нули (например, `2.1` или `3`) — с фиксированными двумя знаками или в минимальной записи? → A: Фиксированные два знака с хвостовыми нулями: `2.1` → `$2.10`, `3` → `$3.00`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the Moonshot pill balance rounded to hundredths (Priority: P1)

A user works in an OpenCode session with an active model of either Moonshot pay-as-you-go provider (`moonshotai` global or `moonshotai-cn` China). When the balance loads — initially or on a periodic refresh — the pill shows the available balance rounded to two decimal places using ordinary arithmetic rounding, prefixed with the platform currency symbol. A figure such as `2.123456` is displayed as `2.12`; `49.58894` is displayed as `49.59`. Every other Moonshot behavior — currency, insufficient-balance text, lifecycle, errors — stays exactly as it is today.

**Why this priority**: The pill is the primary, always-visible balance surface and the main place where long raw figures (`49.58894`) hurt readability. Rounding here delivers the core user value on its own.

**Independent Test**: Feed the pill simulated successful balance responses with figures of varying fractional length (more than two decimals, exactly two, one, none, exact half-boundaries, negatives) on both platforms, and verify each rendered pill amount equals the value rounded to two decimals.

**Acceptance Scenarios**:

1. **Given** an active `moonshotai` model and a successful response with available balance `2.123456`, **When** the retrieval completes, **Then** the pill shows `$2.12`.
2. **Given** an active `moonshotai-cn` model and the same figure, **When** the retrieval completes, **Then** the pill shows `¥2.12` — same rounding, platform's own currency.
3. **Given** a successful response with available balance `49.58894`, **When** the retrieval completes, **Then** the pill shows `$49.59` (third decimal `8` rounds the hundredth up).
4. **Given** a successful response whose third decimal digit is `4` or less (for example `3.1449`), **When** the retrieval completes, **Then** the pill shows the hundredths unchanged (`$3.14`).
5. **Given** a successful response whose fractional part ends at or beyond a half of a hundredth (for example `2.125` or `2.1350001`), **When** the retrieval completes, **Then** the pill rounds away from zero (`2.125` → `$2.13`, `2.1350001` → `$2.14`).
6. **Given** a loaded Moonshot pill, **When** a periodic refresh brings a new figure (for example `20.004` after `19.996`), **Then** the pill is replaced by the newly rounded value (`$20.00`), following the existing refresh behavior.
7. **Given** a stale Moonshot pill after a failed refresh, **Then** the pill keeps the last successful balance in the same rounded form it had when loaded.

---

### User Story 2 - See the rounded breakdown in the modal (Priority: P2)

A user opens the loaded or stale Moonshot pill and sees the full breakdown — available, voucher, and cash balance — with every amount rounded to two decimals the same way as in the pill, so the modal never contradicts the pill. Negative cash balances keep their sign convention and are rounded by the same arithmetic rule on the magnitude.

**Why this priority**: The modal is the detailed surface; rounding only some of its amounts, or rounding differently from the pill, would look like a bug. Consistency between the two surfaces is the value.

**Independent Test**: With simulated responses, open the modal in loaded, negative-cash, and stale states on both platforms and verify each amount line equals the reported figure rounded to two decimals and matches the pill's available-balance figure exactly.

**Acceptance Scenarios**:

1. **Given** a loaded `moonshotai` balance with available `49.58894`, voucher `46.58893`, and cash `3.00001`, **When** the user opens the modal, **Then** it shows:
   ```text
   USD
   Available balance: $49.59
   Voucher balance: $46.59
   Cash balance: $3.00

   Sufficient for API calls: Yes
   ```
2. **Given** a loaded `moonshotai-cn` balance with equivalent figures, **When** the user opens the modal, **Then** the same rounded layout appears with the heading `CNY` and `¥`-prefixed amounts.
3. **Given** a loaded response with cash balance `-2.5` and voucher balance `8`, **When** the user opens the modal, **Then** the cash line reads `Cash balance: -$2.50` and the voucher line reads `Voucher balance: $8.00`.
4. **Given** a loaded response with cash balance `-2.125`, **When** the user opens the modal, **Then** the cash line reads `Cash balance: -$2.13` — the magnitude is rounded away from zero and the minus sign stays before the currency symbol.
5. **Given** an open modal, **When** a refresh succeeds for the same model, **Then** every amount in the modal updates to the newly rounded values without closing.
6. **Given** any loaded Moonshot balance, **When** the pill and the modal are compared, **Then** the available-balance figure is identical in both surfaces.

---

### User Story 3 - A displayed zero means insufficient balance (Priority: P3)

A user whose account sits near the insufficiency boundary gets a verdict that always agrees with what the surfaces display: the pill's `Insufficient balance` text and the modal's `Sufficient for API calls:` line are decided from the same rounded-to-hundredths available balance the user sees. Whenever the displayed available balance is `0.00` — whether the reported figure was exactly zero, slightly above, or slightly below — the plugin treats the account as insufficient; any displayed amount above zero stays spendable. All other Moonshot behavior — errors, lifecycle, hiding for other providers — is untouched.

**Why this priority**: It keeps the verdict consistent with the displayed figure in the rare but consequential boundary zone: a user who sees `$0.00` is never shown a green "calls will work" verdict, and one rounded figure drives both the display and the decision. The value is trust, and it is verifiable once the first two stories exist.

**Independent Test**: With boundary fixtures (reported available balance slightly above zero, exactly zero, slightly below zero, and just enough to round above zero) on both platforms, verify the pill text and the modal sufficiency line follow the rounded displayed value.

**Acceptance Scenarios**:

1. **Given** a successful response with available balance `0.004`, **When** the retrieval completes, **Then** the displayed figure is `$0.00`, so the pill shows `Insufficient balance` and the modal shows `Available balance: $0.00` with `Sufficient for API calls: No`.
2. **Given** a successful response with available balance exactly `0`, **When** the retrieval completes, **Then** the existing behavior is unchanged: the pill shows `Insufficient balance`, and the modal shows `Available balance: $0.00` with `Sufficient for API calls: No`.
3. **Given** a successful response with available balance `-0.001`, **When** the retrieval completes, **Then** the pill shows `Insufficient balance` and the modal shows `Available balance: $0.00` — no minus sign on a value that rounds to zero — with `Sufficient for API calls: No`.
4. **Given** a successful response with available balance `0.006`, **When** the retrieval completes, **Then** the displayed figure rounds up to `$0.01` and both the pill and the modal treat the balance as sufficient (`Sufficient for API calls: Yes`).
5. **Given** any model of a non-Moonshot provider — DeepSeek, Z.AI Coding Plan, Kimi For Coding, or any other — **When** the balance surfaces are inspected, **Then** their display behavior is exactly as before this feature.

---

### Edge Cases

- A reported figure has more than two decimal places. The plugin MUST display exactly two decimals produced by arithmetic rounding; no digits beyond the hundredths are shown.
- A reported figure has two or fewer decimal places (for example `2.5`, `3`, `3.14`). Rounding MUST NOT alter it; two-decimal display formatting still applies (`$2.50`, `$3.00`, `$3.14`).
- The third fractional digit is exactly `5` with nothing after it (for example `2.125`) or `5` followed by nonzero digits (`2.1250001`). Both MUST round away from zero (`2.13`); the latter is unambiguous regardless of tie rule.
- A negative figure rounds to zero (for example cash balance `-0.001`). The displayed amount MUST be `0.00` without a minus sign; the plugin MUST NOT display `-0.00`.
- A negative figure with a nonzero rounded hundredth (for example `-2.125`). The magnitude MUST be rounded away from zero (`2.13`) and the minus sign kept before the currency symbol (`-$2.13`).
- The available balance is above zero but rounds to `0.00` (for example `0.004`). The displayed figure and the verdict MUST agree: the pill shows `Insufficient balance` (not `$0.00`) and the modal shows `Available balance: $0.00` with `Sufficient for API calls: No`.
- The rounded available balance is at or below zero — including reported values that round to `0.00` from either side. Existing insufficient behavior applies unchanged: pill shows `Insufficient balance`, modal shows the reported figures rounded and `Sufficient for API calls: No`.
- A retrieval fails or the pill goes stale. Rounding has no effect on failure reasons, stale preservation, retry, or lifecycle; a stale pill keeps the last successful rounded snapshot.
- A platform returns a malformed or unusable figure. Existing malformed-response behavior applies; rounding is never attempted on unusable values.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: For the Moonshot providers `moonshotai` and `moonshotai-cn`, every displayed balance amount — the pill's available balance and the modal's available, voucher, and cash balances — MUST be rounded to two decimal places using arithmetic rounding (halves round away from zero; e.g. `2.123456` → `2.12`, `2.125` → `2.13`, `-2.125` → `-2.13`).
- **FR-002**: Rounded amounts MUST be displayed with exactly two decimal places, including trailing zeros (`2.1` → `2.10`, `3` → `3.00`), locale-independent, with the platform currency symbol as before.
- **FR-003**: The rounding rule MUST be identical in the pill and in the modal, and the modal's available-balance figure MUST equal the pill's figure for the same snapshot.
- **FR-004**: The `Insufficient balance` pill text and the `Sufficient for API calls:` verdict MUST be derived from the available balance rounded to two decimals — the same figure the user sees — against the documented at-or-below-zero boundary: a displayed `0.00` is insufficient, a displayed amount above zero is sufficient. For the balance amounts themselves, rounding affects display only.
- **FR-005**: A negative amount whose rounded value is zero MUST be displayed as `0.00` without a minus sign; other negative amounts MUST keep the minus sign before the currency symbol and round by magnitude away from zero.
- **FR-006**: Rounding MUST apply on every presentation of a successful balance: first load and every successful periodic refresh, including the updated amounts in an open modal; a stale pill MUST keep the last successful rounded snapshot.
- **FR-007**: The display behavior of every other provider (DeepSeek, Z.AI Coding Plan, Kimi For Coding subscription providers, and all others) MUST remain exactly as before this feature; the rounding rule MUST NOT apply to them.
- **FR-008**: Apart from displayed amount precision, all existing Moonshot behavior MUST remain unchanged: currency symbols and codes, labels and layout, `Insufficient balance` text, failure messages, refresh, stale, retry, isolation, and lifecycle rules from the foundation and Moonshot features.

### Key Entities *(include if feature involves data)*

- **Displayed Balance Amount**: One money figure as shown to the user (pill or modal line): the reported value rendered with exactly two decimals after arithmetic rounding, the platform currency symbol, and the existing negative-amount sign convention.
- **Sufficiency Signal**: The existing verdict derived from the available balance rounded to two decimals against the documented at-or-below-zero boundary; it always matches the displayed figure and never uses the raw reported precision.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of successful-balance fixtures with more than two fractional digits, the pill shows the value rounded to exactly two decimals per the arithmetic rule (e.g. `2.123456` → `$2.12`, `49.58894` → `$49.59`); in 0% of fixtures does the pill show more than two decimals for Moonshot providers.
- **SC-002**: In 100% of fixtures with two or fewer fractional digits, the displayed numeric value is unchanged by rounding, and two-decimal formatting with trailing zeros is applied consistently.
- **SC-003**: In 100% of fixtures, every modal amount equals the reported value rounded by the same rule as the pill, including available, voucher, and cash lines, and the modal's available figure matches the pill's figure exactly.
- **SC-004**: In 100% of half-boundary fixtures (`x.xx5` and `x.xx5…`), rounding goes away from zero for both positive and negative amounts; in 0% of fixtures does a rounded-to-zero negative amount render with a minus sign.
- **SC-005**: In 100% of boundary fixtures, the pill text and the `Sufficient for API calls:` verdict follow the rounded displayed value: `0.004` and `-0.001` both render `Available balance: $0.00` (no minus) in the modal with `Insufficient balance` / `No`; `0` keeps the existing `Insufficient balance` / `No`; `0.006` renders `$0.01` with `Yes`.
- **SC-006**: In 100% of non-Moonshot provider tests, the displayed amounts are byte-for-byte identical to the pre-feature behavior.
- **SC-007**: All existing automated tests for the foundation and Moonshot features continue to pass, except those that asserted full-precision Moonshot display, which are updated to the rounded expectations.

### Out of Scope

- Rounding or reformatting balances for any provider other than `moonshotai` and `moonshotai-cn`.
- Thousand grouping separators, currency conversion, or a configurable precision.
- Changing the insufficiency boundary, error messages, modal layout, labels, or titles.
- Rounding in any non-balance context (there are no other numeric Moonshot displays).

## Assumptions

- "moonshot" and "moonshot-cn" in the request refer to the OpenCode provider identifiers `moonshotai` (global) and `moonshotai-cn` (China) implemented in this repository (verified in `src/providers/moonshot/constants.ts` on 2026-12-14).
- "Арифметические правила" (arithmetic rounding) means round-half-away-from-zero, the standard mathematical rounding: the third fractional digit `5` and anything after it rounds the hundredth away from zero (`2.125` → `2.13`, `-2.125` → `-2.13`); below `.5` rounds toward zero (`2.1249` → `2.12`).
- Rounded amounts are shown with exactly two decimals, keeping trailing zeros (`$2.10`, `$3.00`), for a consistent currency look in both surfaces. The user's example (`2.123456` → `2.12`) fixes the precision but not the trailing-zero style; fixed two decimals is the common convention for money display.
- Rounding changes rendered text only; stored snapshot figures remain the reported values, and rounding is applied at render time. The sufficiency verdict is the one decision computed from the rounded (displayed) available balance against the at-or-below-zero boundary, so a displayed `$0.00` is always treated as insufficient (user-confirmed clarification). This supersedes the full-precision display rule of the Moonshot feature (FR-004/FR-005 of spec 004) for these two providers only.
- The feature touches the Moonshot presentation only; no adapter request, response parsing, error, or lifecycle changes are expected.
