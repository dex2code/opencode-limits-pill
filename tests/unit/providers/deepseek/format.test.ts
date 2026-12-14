import { describe, expect, it } from "vitest"
import type { DeepSeekBalance } from "../../../../src/providers/deepseek/balance.ts"
import { decodeDeepSeekBalance } from "../../../../src/providers/deepseek/balance.ts"
import {
  formatDeepSeekAmount,
  formatDeepSeekDetails,
  formatDeepSeekPill,
} from "../../../../src/providers/deepseek/format.ts"
import { balanceResponse, wireEntry } from "../../../helpers/deepseek.ts"

function decode(entries = [wireEntry()], isAvailable = true): DeepSeekBalance {
  const balance = decodeDeepSeekBalance(balanceResponse(entries, isAvailable))
  if (balance === undefined) throw new Error("fixture must be valid")
  return balance
}

describe("DeepSeek pill formatting", () => {
  it("formats USD and CNY amounts with symbols and preserves reported digits", () => {
    expect(formatDeepSeekAmount("USD", "110.00")).toBe("$110.00")
    expect(formatDeepSeekAmount("CNY", "50.00")).toBe("¥50.00")
    expect(formatDeepSeekAmount("USD", "12.3450")).toBe("$12.3450")
  })

  it("formats other valid currency codes with a code prefix and space", () => {
    expect(formatDeepSeekAmount("EUR", "12.00")).toBe("EUR 12.00")
  })

  it("joins totals in response order with the middle-dot separator", () => {
    const balance = decode(
      [
        wireEntry({
          currency: "CNY",
          total_balance: "50.00",
          granted_balance: "0.00",
          topped_up_balance: "50.00",
        }),
        wireEntry(),
      ],
      true,
    )

    expect(formatDeepSeekPill(balance)).toBe("¥50.00 · $110.00")
  })

  it("shows Insufficient balance whenever is_available is false", () => {
    expect(formatDeepSeekPill(decode([wireEntry()], false))).toBe("Insufficient balance")
  })

  it("uses is_available rather than the amount to decide sufficiency", () => {
    expect(
      formatDeepSeekPill(
        decode(
          [
            wireEntry({
              total_balance: "0.00",
              granted_balance: "0.00",
              topped_up_balance: "0.00",
            }),
          ],
          true,
        ),
      ),
    ).toBe("$0.00")
    expect(formatDeepSeekPill(decode([wireEntry()], false))).toBe("Insufficient balance")
  })

  it("never includes percentage, reset, renewal, or quota text", () => {
    const pill = formatDeepSeekPill(decode([wireEntry()], true))
    expect(pill).not.toMatch(/%|reset|renew|quota|period/i)
  })
})

describe("DeepSeek detail formatting", () => {
  it("formats the exact single-currency breakdown and availability line", () => {
    expect(formatDeepSeekDetails(decode([wireEntry()], true))).toBe(
      [
        "USD",
        "Total balance: $110.00",
        "Granted balance: $10.00",
        "Topped-up balance: $100.00",
        "",
        "Sufficient for API calls: Yes",
      ].join("\n"),
    )
  })

  it("formats multiple currencies in response order with blank-line separation", () => {
    const balance = decode(
      [
        wireEntry({
          currency: "CNY",
          total_balance: "50.00",
          granted_balance: "0.00",
          topped_up_balance: "50.00",
        }),
        wireEntry(),
      ],
      true,
    )

    expect(formatDeepSeekDetails(balance)).toBe(
      [
        "CNY",
        "Total balance: ¥50.00",
        "Granted balance: ¥0.00",
        "Topped-up balance: ¥50.00",
        "",
        "USD",
        "Total balance: $110.00",
        "Granted balance: $10.00",
        "Topped-up balance: $100.00",
        "",
        "Sufficient for API calls: Yes",
      ].join("\n"),
    )
  })

  it("formats a fallback currency with the code prefix in all three lines", () => {
    const balance = decode(
      [
        wireEntry({
          currency: "EUR",
          total_balance: "12.00",
          granted_balance: "2.00",
          topped_up_balance: "10.00",
        }),
      ],
      true,
    )

    expect(formatDeepSeekDetails(balance)).toBe(
      [
        "EUR",
        "Total balance: EUR 12.00",
        "Granted balance: EUR 2.00",
        "Topped-up balance: EUR 10.00",
        "",
        "Sufficient for API calls: Yes",
      ].join("\n"),
    )
  })

  it("shows reported values with No when is_available is false and adds no trailing newline", () => {
    const details = formatDeepSeekDetails(decode([wireEntry()], false))
    expect(details).toBe(
      [
        "USD",
        "Total balance: $110.00",
        "Granted balance: $10.00",
        "Topped-up balance: $100.00",
        "",
        "Sufficient for API calls: No",
      ].join("\n"),
    )
    expect(details.endsWith("\n")).toBe(false)
  })

  it("preserves precision and mismatched totals without recalculating", () => {
    const balance = decode(
      [
        wireEntry({
          total_balance: "12.3450",
          granted_balance: "1.000",
          topped_up_balance: "2.00",
        }),
      ],
      true,
    )

    const details = formatDeepSeekDetails(balance)
    expect(details).toContain("Total balance: $12.3450")
    expect(details).toContain("Granted balance: $1.000")
    expect(details).toContain("Topped-up balance: $2.00")
    expect(details).not.toMatch(/%|reset|renew|quota|top up|top-up action/i)
  })
})
