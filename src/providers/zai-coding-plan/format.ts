import {
  ZAI_DETAIL_LABELS,
  ZAI_GENERIC_SUBSCRIPTION_TITLE,
  ZAI_GROUP_SEPARATOR,
  ZAI_PILL_PERCENT_SUFFIX,
  ZAI_PILL_PREFIX,
  ZAI_RESET_LABELS,
  ZAI_TIER_LABELS,
  ZAI_TIME_MS,
  ZAI_WINDOW_HEADINGS,
} from "./constants.ts"
import type { ZaiCodingPlanUsage, ZaiCodingPlanWindowUsage } from "./usage.ts"

/**
 * Formats a reported number exactly as reported, grouping the integer part of credit
 * figures with commas. No `Intl` or locale APIs are used so the output is deterministic.
 */
function formatNumber(value: number, groupIntegerPart: boolean): string {
  const text = String(value)
  if (!groupIntegerPart) return text
  const [integerPart, fractionalPart] = text.split(".")
  const grouped = (integerPart ?? "").replace(/\B(?=(\d{3})+(?!\d))/g, ZAI_GROUP_SEPARATOR)
  return fractionalPart === undefined ? grouped : `${grouped}.${fractionalPart}`
}

/**
 * Formats the compact pill text: the 5-hour window's reported used percentage.
 */
export function formatZaiCodingPlanPill(usage: ZaiCodingPlanUsage): string {
  const percentage = formatNumber(usage.fiveHourWindow.usedPercentage, false)
  return `${ZAI_PILL_PREFIX}${percentage}${ZAI_PILL_PERCENT_SUFFIX}`
}

/**
 * Formats the subscription name for the modal title from the reported tier. An unknown or
 * missing tier yields the generic subscription name.
 */
export function formatZaiCodingPlanTitle(tier: string | undefined): string {
  const label = tier === undefined ? undefined : ZAI_TIER_LABELS[tier]
  return label === undefined
    ? ZAI_GENERIC_SUBSCRIPTION_TITLE
    : `${ZAI_GENERIC_SUBSCRIPTION_TITLE} ${label}`
}

/**
 * Formats an epoch-milliseconds instant as `YYYY-MM-DD HH:mm` in UTC with zero padding.
 */
function formatUtcInstant(epochMilliseconds: number): string {
  const instant = new Date(epochMilliseconds)
  const year = String(instant.getUTCFullYear()).padStart(4, "0")
  const month = String(instant.getUTCMonth() + 1).padStart(2, "0")
  const day = String(instant.getUTCDate()).padStart(2, "0")
  const hours = String(instant.getUTCHours()).padStart(2, "0")
  const minutes = String(instant.getUTCMinutes()).padStart(2, "0")
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

/**
 * Formats the relative countdown to a reset instant as `Nd Nh Nm`, omitting zero-valued
 * leading units. Returns undefined when the reset is less than a minute away or elapsed.
 */
function formatRelativeReset(resetAt: number, nowMs: number): string | undefined {
  const residual = resetAt - nowMs
  if (residual < ZAI_TIME_MS.minute) return undefined

  const days = Math.floor(residual / ZAI_TIME_MS.day)
  const hours = Math.floor((residual % ZAI_TIME_MS.day) / ZAI_TIME_MS.hour)
  const minutes = Math.floor((residual % ZAI_TIME_MS.hour) / ZAI_TIME_MS.minute)

  const parts: string[] = []
  if (days > 0) parts.push(`${days}${ZAI_RESET_LABELS.unitSuffixes.day}`)
  if (days > 0 || hours > 0) parts.push(`${hours}${ZAI_RESET_LABELS.unitSuffixes.hour}`)
  parts.push(`${minutes}${ZAI_RESET_LABELS.unitSuffixes.minute}`)
  return parts.join("").trimEnd()
}

/**
 * Formats one window's reset line: a relative countdown with the absolute UTC instant, or
 * the absolute instant alone when the reset is less than a minute away or has elapsed.
 */
function formatResetLine(resetAt: number, nowMs: number): string {
  const instant = formatUtcInstant(resetAt)
  const relative = formatRelativeReset(resetAt, nowMs)
  if (relative === undefined) return `${ZAI_RESET_LABELS.absolutePrefix}${instant} UTC`
  return `${ZAI_RESET_LABELS.relativePrefix}${relative} ${ZAI_RESET_LABELS.instantPrefix}${instant}${ZAI_RESET_LABELS.instantSuffix}`
}

/**
 * Formats one usage-window block: heading, used/allowance credits line with the used
 * percentage, and the reset line. The reset line is omitted when Z.AI reports no scheduled
 * reset (no usage yet in the window).
 */
function formatWindowBlock(
  heading: string,
  window: ZaiCodingPlanWindowUsage,
  nowMs: number,
): string {
  const used = formatNumber(window.usedCredits, true)
  const allowance = formatNumber(window.allowanceCredits, true)
  const percentage = formatNumber(window.usedPercentage, false)
  const lines = [
    heading,
    `${ZAI_DETAIL_LABELS.usedPrefix}${used}${ZAI_DETAIL_LABELS.usedSeparator}${allowance}${ZAI_DETAIL_LABELS.creditsSuffix}${percentage}%)`,
  ]
  if (window.nextResetAt !== undefined) {
    lines.push(formatResetLine(window.nextResetAt, nowMs))
  }
  return lines.join(ZAI_DETAIL_LABELS.lineSeparator)
}

/**
 * Formats the full modal breakdown: the mandatory 5-hour block and, when reported, the
 * weekly block, separated by exactly one blank line with no trailing newline.
 */
export function formatZaiCodingPlanDetails(usage: ZaiCodingPlanUsage, nowMs: number): string {
  const blocks = [formatWindowBlock(ZAI_WINDOW_HEADINGS.fiveHour, usage.fiveHourWindow, nowMs)]
  if (usage.weeklyWindow !== undefined) {
    blocks.push(formatWindowBlock(ZAI_WINDOW_HEADINGS.weekly, usage.weeklyWindow, nowMs))
  }
  return blocks.join(ZAI_DETAIL_LABELS.blockSeparator)
}
