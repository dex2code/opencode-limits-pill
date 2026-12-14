import type { MoonshotBalance } from "./balance.ts"
import {
  MOONSHOT_DETAIL_BLOCK_SEPARATOR,
  MOONSHOT_DETAIL_LABELS,
  MOONSHOT_DETAIL_LINE_SEPARATOR,
  MOONSHOT_INSUFFICIENT_PILL,
  MOONSHOT_SUFFICIENCY_NO,
  MOONSHOT_SUFFICIENCY_PREFIX,
  MOONSHOT_SUFFICIENCY_YES,
} from "./constants.ts"
import type { MoonshotPlatform } from "./ports.ts"

/**
 * Formats one reported amount with the platform symbol in shortest exact decimal form.
 *
 * Rendering is the language default number-to-string conversion: no `Intl`, no rounding,
 * no grouping; negative amounts place the minus sign before the currency symbol.
 */
export function formatMoonshotAmount(symbol: string, amount: number): string {
  return amount < 0 ? `-${symbol}${String(-amount)}` : `${symbol}${String(amount)}`
}

/**
 * Formats the compact pill text for one validated balance snapshot.
 *
 * The reported available balance is the only input to the sufficiency check: `<= 0` renders
 * the fixed insufficient pill; otherwise the amount is shown as reported.
 */
export function formatMoonshotPill(balance: MoonshotBalance, platform: MoonshotPlatform): string {
  if (balance.availableBalance <= 0) return MOONSHOT_INSUFFICIENT_PILL
  return formatMoonshotAmount(platform.currencySymbol, balance.availableBalance)
}

/**
 * Formats the full balance breakdown and sufficiency line for the details modal.
 *
 * The block is exactly the platform currency heading, the three labelled reported figures,
 * one blank line, and one final sufficiency line derived from `availableBalance > 0`. There
 * is no trailing newline; reported values are displayed without derivation.
 */
export function formatMoonshotDetails(
  balance: MoonshotBalance,
  platform: MoonshotPlatform,
): string {
  const lines = [
    platform.currencyCode,
    `${MOONSHOT_DETAIL_LABELS.availableBalance} ${formatMoonshotAmount(platform.currencySymbol, balance.availableBalance)}`,
    `${MOONSHOT_DETAIL_LABELS.voucherBalance} ${formatMoonshotAmount(platform.currencySymbol, balance.voucherBalance)}`,
    `${MOONSHOT_DETAIL_LABELS.cashBalance} ${formatMoonshotAmount(platform.currencySymbol, balance.cashBalance)}`,
  ]
  const sufficiency =
    balance.availableBalance > 0 ? MOONSHOT_SUFFICIENCY_YES : MOONSHOT_SUFFICIENCY_NO
  return [
    lines.join(MOONSHOT_DETAIL_LINE_SEPARATOR),
    `${MOONSHOT_SUFFICIENCY_PREFIX}${sufficiency}`,
  ].join(MOONSHOT_DETAIL_BLOCK_SEPARATOR)
}
