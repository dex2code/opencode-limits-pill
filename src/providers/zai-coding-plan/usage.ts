import { isPlainRecord, isValidEnvelopeCode, type UnknownRecord } from "../../core/index.ts"
import {
  ZAI_ENTRY_FIELDS,
  ZAI_ENTRY_TYPE_CREDIT_LIMIT,
  ZAI_ENVELOPE_FIELDS,
  ZAI_ENVELOPE_KEY_REJECTED_CODE,
  ZAI_ENVELOPE_NO_PLAN_CODE,
  ZAI_ENVELOPE_SUCCESS_CODE,
  ZAI_FIVE_HOUR_WINDOW,
  ZAI_WEEKLY_WINDOW,
} from "./constants.ts"
import type { ZaiCodingPlanFailureKind } from "./errors.ts"

/**
 * One validated usage window reported by Z.AI.
 */
export interface ZaiCodingPlanWindowUsage {
  /** The window's credit allowance as reported. */
  readonly allowanceCredits: number
  /** The used credits as reported. */
  readonly usedCredits: number
  /** The unused credits as reported. */
  readonly remainingCredits: number
  /** The used percentage as reported; may be fractional or above 100. */
  readonly usedPercentage: number
  /**
   * The reset instant in epoch milliseconds. Undefined when Z.AI reports no scheduled reset,
   * which happens before the window's first usage.
   */
  readonly nextResetAt: number | undefined
}

/**
 * A validated Z.AI Coding Plan usage snapshot.
 */
export interface ZaiCodingPlanUsage {
  /** The raw subscription tier as reported; undefined when absent. */
  readonly tier: string | undefined
  /** The mandatory rolling 5-hour usage window. */
  readonly fiveHourWindow: ZaiCodingPlanWindowUsage
  /** The weekly usage window when reported by Z.AI. */
  readonly weeklyWindow: ZaiCodingPlanWindowUsage | undefined
}

/**
 * The outcome of decoding one untrusted quota envelope: a validated usage snapshot or a
 * recognized failure kind — carrying the validated envelope code for the code-bearing kind —
 * for safe error mapping.
 */
export type ZaiCodingPlanDecodeResult =
  | { readonly kind: "usage"; readonly usage: ZaiCodingPlanUsage }
  | {
      readonly kind: "failure"
      readonly failure: ZaiCodingPlanFailureKind
      readonly code?: number
    }

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
}

function matchesWindow(
  record: UnknownRecord,
  window: { readonly unit: number; readonly number: number },
): boolean {
  return (
    record[ZAI_ENTRY_FIELDS.unit] === window.unit &&
    record[ZAI_ENTRY_FIELDS.number] === window.number
  )
}

function decodeWindow(record: UnknownRecord): ZaiCodingPlanWindowUsage | undefined {
  const usage = record[ZAI_ENTRY_FIELDS.usage]
  const currentValue = record[ZAI_ENTRY_FIELDS.currentValue]
  const remaining = record[ZAI_ENTRY_FIELDS.remaining]
  const percentage = record[ZAI_ENTRY_FIELDS.percentage]
  const nextResetTime = record[ZAI_ENTRY_FIELDS.nextResetTime]

  if (nextResetTime !== undefined && !isNonNegativeFiniteNumber(nextResetTime)) {
    return undefined
  }
  if (
    !isNonNegativeFiniteNumber(usage) ||
    !isNonNegativeFiniteNumber(currentValue) ||
    !isNonNegativeFiniteNumber(remaining) ||
    !isNonNegativeFiniteNumber(percentage)
  ) {
    return undefined
  }

  return {
    allowanceCredits: usage,
    usedCredits: currentValue,
    remainingCredits: remaining,
    usedPercentage: percentage,
    nextResetAt: nextResetTime,
  }
}

/**
 * Decodes and validates one untrusted Z.AI quota envelope.
 *
 * The documented failure codes (key rejection 1000, plan-less key 1113) are recognized
 * first, whatever the success flag says, because Z.AI reports rejected keys inside
 * successful HTTP responses. Any other validated numeric envelope code that is not the
 * success code is reported as the code-bearing provider-error failure with that number. A
 * response is successful only when `success` is true and `code` is 200; a missing,
 * non-numeric, out-of-range, or success code in a failed envelope, and every unrecognized
 * shape, is the frozen unexpected-response failure. Only the credit-entry rows matching the
 * 5-hour and weekly window pairs are recognized; unknown entry kinds and window pairs are
 * ignored, unknown fields are ignored, reported values are preserved exactly. A recognized
 * entry's credit figures and percentage must be finite non-negative numbers, and
 * `nextResetTime` must be one when reported; an omitted reset (Z.AI schedules none before
 * the window's first usage) is preserved as absent. A missing, duplicated, or malformed
 * 5-hour window or a damaged recognized weekly window fails the whole decode.
 */
export function decodeZaiCodingPlanUsage(value: unknown): ZaiCodingPlanDecodeResult {
  if (!isPlainRecord(value)) return { kind: "failure", failure: "unexpectedResponse" }

  const code = value[ZAI_ENVELOPE_FIELDS.code]
  if (code === ZAI_ENVELOPE_KEY_REJECTED_CODE) {
    return { kind: "failure", failure: "credentialRejected" }
  }
  if (code === ZAI_ENVELOPE_NO_PLAN_CODE) {
    return { kind: "failure", failure: "noPlan" }
  }
  if (isValidEnvelopeCode(code) && code !== ZAI_ENVELOPE_SUCCESS_CODE) {
    return { kind: "failure", failure: "providerErrorCode", code }
  }
  if (value[ZAI_ENVELOPE_FIELDS.success] !== true || code !== ZAI_ENVELOPE_SUCCESS_CODE) {
    return { kind: "failure", failure: "unexpectedResponse" }
  }

  const data = value[ZAI_ENVELOPE_FIELDS.data]
  if (!isPlainRecord(data)) return { kind: "failure", failure: "unexpectedResponse" }

  const rawTier = data[ZAI_ENVELOPE_FIELDS.level]
  if (rawTier !== undefined && typeof rawTier !== "string") {
    return { kind: "failure", failure: "unexpectedResponse" }
  }

  const limits = data[ZAI_ENVELOPE_FIELDS.limits]
  if (!Array.isArray(limits) || limits.length === 0) {
    return { kind: "failure", failure: "unexpectedResponse" }
  }

  let fiveHourWindow: ZaiCodingPlanWindowUsage | undefined
  let weeklyWindow: ZaiCodingPlanWindowUsage | undefined
  for (const rawEntry of limits) {
    if (!isPlainRecord(rawEntry)) continue
    if (rawEntry[ZAI_ENTRY_FIELDS.type] !== ZAI_ENTRY_TYPE_CREDIT_LIMIT) continue

    if (matchesWindow(rawEntry, ZAI_FIVE_HOUR_WINDOW)) {
      const decoded = decodeWindow(rawEntry)
      if (decoded === undefined || fiveHourWindow !== undefined) {
        return { kind: "failure", failure: "unexpectedResponse" }
      }
      fiveHourWindow = decoded
      continue
    }

    if (matchesWindow(rawEntry, ZAI_WEEKLY_WINDOW)) {
      const decoded = decodeWindow(rawEntry)
      if (decoded === undefined || weeklyWindow !== undefined) {
        return { kind: "failure", failure: "unexpectedResponse" }
      }
      weeklyWindow = decoded
    }
  }

  if (fiveHourWindow === undefined) return { kind: "failure", failure: "unexpectedResponse" }

  return {
    kind: "usage",
    usage: { tier: rawTier, fiveHourWindow, weeklyWindow },
  }
}
