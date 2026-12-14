import { MOONSHOT_RESPONSE_FIELDS } from "./constants.ts"

/**
 * A validated Moonshot balance snapshot with the three reported figures carried exactly.
 */
export interface MoonshotBalance {
  /** Spendable balance (cash + voucher) as reported; any sign, ≤ 0 blocks API calls. */
  readonly availableBalance: number
  /** Free-credit balance as reported. */
  readonly voucherBalance: number
  /** Paid balance as reported; may be negative (owed money). */
  readonly cashBalance: number
}

type UnknownRecord = Record<string, unknown>

function isPlainRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function readFiniteNumber(record: UnknownRecord, field: string): number | undefined {
  const value = record[field]
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

/**
 * Decodes and validates an untrusted Moonshot balance response.
 *
 * Success requires a plain object with `code` exactly the number 0 and a plain-object `data`
 * whose three figures are present, numeric, and finite; any sign is valid and unknown fields
 * (including `scode` and `status`) are ignored. Returns undefined for any violation; the
 * caller maps it onto the unexpected-response failure. Values are carried as reported with
 * no derivation.
 */
export function decodeMoonshotBalance(value: unknown): MoonshotBalance | undefined {
  if (!isPlainRecord(value)) return undefined

  const code = value[MOONSHOT_RESPONSE_FIELDS.code]
  if (typeof code !== "number" || code !== 0) return undefined

  const data = value[MOONSHOT_RESPONSE_FIELDS.data]
  if (!isPlainRecord(data)) return undefined

  const availableBalance = readFiniteNumber(data, MOONSHOT_RESPONSE_FIELDS.availableBalance)
  const voucherBalance = readFiniteNumber(data, MOONSHOT_RESPONSE_FIELDS.voucherBalance)
  const cashBalance = readFiniteNumber(data, MOONSHOT_RESPONSE_FIELDS.cashBalance)
  if (availableBalance === undefined || voucherBalance === undefined || cashBalance === undefined) {
    return undefined
  }

  return { availableBalance, voucherBalance, cashBalance }
}
