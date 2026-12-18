import { isPlainRecord, isValidEnvelopeCode, type UnknownRecord } from "../../core/index.ts"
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

/**
 * The outcome of decoding one untrusted Moonshot balance response: the validated balance, a
 * provider-reported envelope error code, or a structural anomaly for the frozen
 * unexpected-response reason.
 */
export type MoonshotBalanceDecodeResult =
  | { readonly kind: "balance"; readonly balance: MoonshotBalance }
  | { readonly kind: "providerError"; readonly code: number }
  | { readonly kind: "malformed" }

function readFiniteNumber(record: UnknownRecord, field: string): number | undefined {
  const value = record[field]
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

/**
 * Decodes and validates an untrusted Moonshot balance response.
 *
 * A plain-object payload whose `code` is a validated numeric envelope code other than the
 * documented success code `0` is reported as the code-bearing provider-error result. Success
 * requires `code` exactly 0 and a plain-object `data` whose three figures are present,
 * numeric, and finite; any sign is valid and unknown fields (including `scode` and `status`)
 * are ignored. A missing, non-numeric, or out-of-range code, a failed envelope, or a shape
 * violation is the malformed result; the caller maps it onto the frozen unexpected-response
 * failure. Values are carried as reported with no derivation.
 */
export function decodeMoonshotBalance(value: unknown): MoonshotBalanceDecodeResult {
  if (!isPlainRecord(value)) return { kind: "malformed" }

  const code = value[MOONSHOT_RESPONSE_FIELDS.code]
  if (!isValidEnvelopeCode(code)) return { kind: "malformed" }
  if (code !== 0) return { kind: "providerError", code }

  const data = value[MOONSHOT_RESPONSE_FIELDS.data]
  if (!isPlainRecord(data)) return { kind: "malformed" }

  const availableBalance = readFiniteNumber(data, MOONSHOT_RESPONSE_FIELDS.availableBalance)
  const voucherBalance = readFiniteNumber(data, MOONSHOT_RESPONSE_FIELDS.voucherBalance)
  const cashBalance = readFiniteNumber(data, MOONSHOT_RESPONSE_FIELDS.cashBalance)
  if (availableBalance === undefined || voucherBalance === undefined || cashBalance === undefined) {
    return { kind: "malformed" }
  }

  return { kind: "balance", balance: { availableBalance, voucherBalance, cashBalance } }
}
