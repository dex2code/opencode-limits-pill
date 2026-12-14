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
import { roundToHundredths } from "./round.ts"

/**
 * Formats one reported amount with the platform symbol, rounded to hundredths.
 *
 * The amount is rounded by `roundToHundredths` and rendered as fixed two-decimal text:
 * no `Intl`, no grouping; negative amounts place the minus sign before the currency
 * symbol.
 */
export function formatMoonshotAmount(symbol: string, amount: number): string {
  const rounded = roundToHundredths(amount)
  return rounded.display.startsWith("-")
    ? `-${symbol}${rounded.display.slice(1)}`
    : `${symbol}${rounded.display}`
}

/**
 * Formats the compact pill text for one validated balance snapshot.
 *
 * The verdict is derived from the available balance rounded to hundredths — the same
 * figure the user sees: a displayed `0.00` renders the fixed insufficient pill, any
 * positive rounded amount renders as `<symbol><display>`.
 */
export function formatMoonshotPill(balance: MoonshotBalance, platform: MoonshotPlatform): string {
  const available = roundToHundredths(balance.availableBalance)
  if (!available.isPositive) return MOONSHOT_INSUFFICIENT_PILL
  return `${platform.currencySymbol}${available.display}`
}

/**
 * Formats the full balance breakdown and sufficiency line for the details modal.
 *
 * The block is exactly the platform currency heading, the three labelled reported figures
 * (each rounded to hundredths by `formatMoonshotAmount`), one blank line, and one final
 * sufficiency line derived from the rounded available balance, so the verdict always
 * matches the displayed figure. There is no trailing newline.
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
  const sufficiency = roundToHundredths(balance.availableBalance).isPositive
    ? MOONSHOT_SUFFICIENCY_YES
    : MOONSHOT_SUFFICIENCY_NO
  return [
    lines.join(MOONSHOT_DETAIL_LINE_SEPARATOR),
    `${MOONSHOT_SUFFICIENCY_PREFIX}${sufficiency}`,
  ].join(MOONSHOT_DETAIL_BLOCK_SEPARATOR)
}
