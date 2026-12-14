import type { DeepSeekBalance } from "./balance.ts"
import {
  DEEPSEEK_CURRENCY_PREFIXES,
  DEEPSEEK_CURRENCY_SEPARATOR,
  DEEPSEEK_DETAIL_BLOCK_SEPARATOR,
  DEEPSEEK_DETAIL_LABELS,
  DEEPSEEK_DETAIL_LINE_SEPARATOR,
  DEEPSEEK_FALLBACK_CURRENCY_SUFFIX,
  DEEPSEEK_INSUFFICIENT_PILL,
  DEEPSEEK_SUFFICIENCY_NO,
  DEEPSEEK_SUFFICIENCY_PREFIX,
  DEEPSEEK_SUFFICIENCY_YES,
} from "./constants.ts"

/**
 * Formats one reported amount with the currency prefix from the display contract.
 */
export function formatDeepSeekAmount(currency: string, amount: string): string {
  const prefix = DEEPSEEK_CURRENCY_PREFIXES[currency]
  return prefix === undefined
    ? `${currency}${DEEPSEEK_FALLBACK_CURRENCY_SUFFIX}${amount}`
    : `${prefix}${amount}`
}

/**
 * Formats the compact pill text for one validated balance snapshot.
 */
export function formatDeepSeekPill(balance: DeepSeekBalance): string {
  if (!balance.isAvailable) return DEEPSEEK_INSUFFICIENT_PILL
  return balance.entries
    .map((entry) => formatDeepSeekAmount(entry.currency, entry.totalBalance))
    .join(DEEPSEEK_CURRENCY_SEPARATOR)
}

/**
 * Formats the full per-currency breakdown and sufficiency line for the details modal.
 */
export function formatDeepSeekDetails(balance: DeepSeekBalance): string {
  const blocks = balance.entries.map((entry) =>
    [
      entry.currency,
      `${DEEPSEEK_DETAIL_LABELS.totalBalance} ${formatDeepSeekAmount(entry.currency, entry.totalBalance)}`,
      `${DEEPSEEK_DETAIL_LABELS.grantedBalance} ${formatDeepSeekAmount(entry.currency, entry.grantedBalance)}`,
      `${DEEPSEEK_DETAIL_LABELS.toppedUpBalance} ${formatDeepSeekAmount(entry.currency, entry.toppedUpBalance)}`,
    ].join(DEEPSEEK_DETAIL_LINE_SEPARATOR),
  )
  const sufficiency = balance.isAvailable ? DEEPSEEK_SUFFICIENCY_YES : DEEPSEEK_SUFFICIENCY_NO
  return [
    blocks.join(DEEPSEEK_DETAIL_BLOCK_SEPARATOR),
    `${DEEPSEEK_SUFFICIENCY_PREFIX}${sufficiency}`,
  ].join(DEEPSEEK_DETAIL_BLOCK_SEPARATOR)
}
