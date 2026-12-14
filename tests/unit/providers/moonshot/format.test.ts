import { describe, expect, it } from "vitest"
import {
  decodeMoonshotBalance,
  type MoonshotBalance,
} from "../../../../src/providers/moonshot/balance.ts"
import { MOONSHOT_AI_CN, MOONSHOT_AI_GLOBAL } from "../../../../src/providers/moonshot/constants.ts"
import {
  formatMoonshotDetails,
  formatMoonshotPill,
} from "../../../../src/providers/moonshot/format.ts"
import { balanceResponse } from "../../../helpers/moonshot.ts"

function balance(figures: Parameters<typeof balanceResponse>[0] = {}): MoonshotBalance {
  const decoded = decodeMoonshotBalance(balanceResponse(figures))
  if (decoded === undefined) throw new Error("fixture must be valid")
  return decoded
}

describe("formatMoonshotPill", () => {
  it("formats the documented example with each platform's symbol and full precision", () => {
    expect(formatMoonshotPill(balance(), MOONSHOT_AI_GLOBAL)).toBe("$49.58894")
    expect(formatMoonshotPill(balance(), MOONSHOT_AI_CN)).toBe("¥49.58894")
  })

  it("renders amounts in shortest exact decimal form without trailing zeros", () => {
    expect(formatMoonshotPill(balance({ available_balance: 8 }), MOONSHOT_AI_GLOBAL)).toBe("$8")
    expect(formatMoonshotPill(balance({ available_balance: 0.5 }), MOONSHOT_AI_GLOBAL)).toBe("$0.5")
    expect(formatMoonshotPill(balance({ available_balance: 100 }), MOONSHOT_AI_CN)).toBe("¥100")
  })

  it("never applies grouping or extra fraction digits", () => {
    const pill = formatMoonshotPill(
      balance({ available_balance: 12345.678901 }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(pill).toBe("$12345.678901")
    expect(pill).not.toContain(",")
    expect(pill).not.toContain(" ")
  })

  it.each([
    ["zero", 0],
    ["negative", -12.5],
    ["tiny negative", -0.01],
  ])("shows Insufficient balance for a %s available balance", (_name, available) => {
    expect(formatMoonshotPill(balance({ available_balance: available }), MOONSHOT_AI_GLOBAL)).toBe(
      "Insufficient balance",
    )
    expect(formatMoonshotPill(balance({ available_balance: available }), MOONSHOT_AI_CN)).toBe(
      "Insufficient balance",
    )
  })

  it("shows a positive available balance even when the cash balance is negative", () => {
    const pill = formatMoonshotPill(
      balance({ available_balance: 10, cash_balance: -2.5 }),
      MOONSHOT_AI_CN,
    )
    expect(pill).toBe("¥10")
  })

  it("stays on one line and never includes quota or reset concepts", () => {
    const pill = formatMoonshotPill(balance(), MOONSHOT_AI_GLOBAL)
    expect(pill).not.toMatch(/[\r\n]|%|reset|renew|quota|period/i)
  })
})

describe("formatMoonshotDetails", () => {
  it("formats the exact global-platform block with the sufficiency line", () => {
    const details = formatMoonshotDetails(balance(), MOONSHOT_AI_GLOBAL)

    expect(details).toBe(
      [
        "USD",
        "Available balance: $49.58894",
        "Voucher balance: $46.58893",
        "Cash balance: $3.00001",
        "",
        "Sufficient for API calls: Yes",
      ].join("\n"),
    )
    expect(details.endsWith("\n")).toBe(false)
  })

  it("formats the China platform with CNY and its symbol, never the global currency", () => {
    const details = formatMoonshotDetails(balance(), MOONSHOT_AI_CN)

    expect(details).toBe(
      [
        "CNY",
        "Available balance: ¥49.58894",
        "Voucher balance: ¥46.58893",
        "Cash balance: ¥3.00001",
        "",
        "Sufficient for API calls: Yes",
      ].join("\n"),
    )
    expect(details).not.toContain("USD")
    expect(details).not.toContain("$")

    const global = formatMoonshotDetails(balance(), MOONSHOT_AI_GLOBAL)
    expect(global).not.toContain("CNY")
    expect(global).not.toContain("¥")
  })

  it("derives the sufficiency line only from the available balance", () => {
    const insufficient = formatMoonshotDetails(
      balance({ available_balance: 0 }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(insufficient).toContain("Available balance: $0")
    expect(insufficient).toContain("Sufficient for API calls: No")

    const negative = formatMoonshotDetails(
      balance({ available_balance: -3.25 }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(negative).toContain("Available balance: -$3.25")
    expect(negative).toContain("Sufficient for API calls: No")

    const sufficientWithNegativeCash = formatMoonshotDetails(
      balance({ available_balance: 10, cash_balance: -2.5 }),
      MOONSHOT_AI_CN,
    )
    expect(sufficientWithNegativeCash).toContain("Cash balance: -¥2.5")
    expect(sufficientWithNegativeCash).toContain("Sufficient for API calls: Yes")
  })

  it("renders negative amounts with the minus sign before the currency symbol", () => {
    const details = formatMoonshotDetails(
      balance({ voucher_balance: -1, cash_balance: -2.5 }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(details).toContain("Voucher balance: -$1")
    expect(details).toContain("Cash balance: -$2.5")
  })

  it("keeps full reported precision without grouping or rounding", () => {
    const details = formatMoonshotDetails(
      balance({
        available_balance: 12345.678901,
        voucher_balance: 46.58893,
        cash_balance: 8,
      }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(details).toContain("Available balance: $12345.678901")
    expect(details).toContain("Voucher balance: $46.58893")
    expect(details).toContain("Cash balance: $8")
    expect(details).not.toContain(",")
  })

  it("contains exactly one sufficiency line and exactly three labelled lines", () => {
    const details = formatMoonshotDetails(balance(), MOONSHOT_AI_GLOBAL)
    expect(details.match(/Sufficient for API calls:/g)).toHaveLength(1)
    expect(details.match(/Available balance:/g)).toHaveLength(1)
    expect(details.match(/Voucher balance:/g)).toHaveLength(1)
    expect(details.match(/Cash balance:/g)).toHaveLength(1)
  })
})
