import {
  DEEPSEEK_AMOUNT_PATTERN,
  DEEPSEEK_CURRENCY_CODE_PATTERN,
  DEEPSEEK_RESPONSE_FIELDS,
} from "./constants.ts"

/**
 * One validated currency balance reported by DeepSeek.
 */
export interface DeepSeekBalanceEntry {
  /** Three-letter uppercase currency code as reported. */
  readonly currency: string
  /** Total available balance string as reported. */
  readonly totalBalance: string
  /** Non-expired granted balance string as reported. */
  readonly grantedBalance: string
  /** Topped-up balance string as reported. */
  readonly toppedUpBalance: string
}

/**
 * A validated DeepSeek balance snapshot.
 */
export interface DeepSeekBalance {
  /** Whether DeepSeek reports the balance as sufficient for API calls. */
  readonly isAvailable: boolean
  /** Currency entries in the order returned by DeepSeek. */
  readonly entries: readonly DeepSeekBalanceEntry[]
}

type UnknownRecord = Record<string, unknown>

function isPlainRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function readString(record: UnknownRecord, field: string): string | undefined {
  const value = record[field]
  return typeof value === "string" ? value : undefined
}

function decodeEntry(
  value: unknown,
  seenCurrencies: Set<string>,
): DeepSeekBalanceEntry | undefined {
  if (!isPlainRecord(value)) return undefined

  const currency = readString(value, DEEPSEEK_RESPONSE_FIELDS.currency)
  const totalBalance = readString(value, DEEPSEEK_RESPONSE_FIELDS.totalBalance)
  const grantedBalance = readString(value, DEEPSEEK_RESPONSE_FIELDS.grantedBalance)
  const toppedUpBalance = readString(value, DEEPSEEK_RESPONSE_FIELDS.toppedUpBalance)

  if (
    currency === undefined ||
    totalBalance === undefined ||
    grantedBalance === undefined ||
    toppedUpBalance === undefined
  ) {
    return undefined
  }
  if (!DEEPSEEK_CURRENCY_CODE_PATTERN.test(currency)) return undefined
  if (seenCurrencies.has(currency)) return undefined
  if (
    !DEEPSEEK_AMOUNT_PATTERN.test(totalBalance) ||
    !DEEPSEEK_AMOUNT_PATTERN.test(grantedBalance) ||
    !DEEPSEEK_AMOUNT_PATTERN.test(toppedUpBalance)
  ) {
    return undefined
  }

  seenCurrencies.add(currency)
  return { currency, totalBalance, grantedBalance, toppedUpBalance }
}

/**
 * Decodes and validates a DeepSeek balance response.
 *
 * Returns undefined for any malformed, incomplete, or duplicate-currency response. Unknown
 * extra properties are ignored; reported order and amount strings are preserved exactly.
 */
export function decodeDeepSeekBalance(value: unknown): DeepSeekBalance | undefined {
  if (!isPlainRecord(value)) return undefined

  const isAvailable = value[DEEPSEEK_RESPONSE_FIELDS.isAvailable]
  if (typeof isAvailable !== "boolean") return undefined

  const balanceInfos = value[DEEPSEEK_RESPONSE_FIELDS.balanceInfos]
  if (!Array.isArray(balanceInfos) || balanceInfos.length === 0) return undefined

  const seenCurrencies = new Set<string>()
  const entries: DeepSeekBalanceEntry[] = []
  for (const rawEntry of balanceInfos) {
    const entry = decodeEntry(rawEntry, seenCurrencies)
    if (entry === undefined) return undefined
    entries.push(entry)
  }

  return { isAvailable, entries }
}
