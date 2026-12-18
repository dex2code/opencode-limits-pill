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
  if (decoded.kind !== "balance") throw new Error("fixture must be valid")
  return decoded.balance
}

describe("formatMoonshotPill", () => {
  it("formats the documented example rounded to hundredths with each platform's symbol", () => {
    expect(formatMoonshotPill(balance(), MOONSHOT_AI_GLOBAL)).toBe("$49.59")
    expect(formatMoonshotPill(balance(), MOONSHOT_AI_CN)).toBe("¥49.59")
  })

  it("renders rounded amounts with fixed two decimals including trailing zeros", () => {
    expect(formatMoonshotPill(balance({ available_balance: 8 }), MOONSHOT_AI_GLOBAL)).toBe("$8.00")
    expect(formatMoonshotPill(balance({ available_balance: 2.123456 }), MOONSHOT_AI_GLOBAL)).toBe(
      "$2.12",
    )
    expect(formatMoonshotPill(balance({ available_balance: 2.1 }), MOONSHOT_AI_GLOBAL)).toBe(
      "$2.10",
    )
    expect(formatMoonshotPill(balance({ available_balance: 100 }), MOONSHOT_AI_CN)).toBe("¥100.00")
  })

  it("rounds halves away from zero on the reported decimal, including binary artifacts", () => {
    expect(formatMoonshotPill(balance({ available_balance: 2.125 }), MOONSHOT_AI_GLOBAL)).toBe(
      "$2.13",
    )
    expect(formatMoonshotPill(balance({ available_balance: 2.675 }), MOONSHOT_AI_GLOBAL)).toBe(
      "$2.68",
    )
  })

  it("never applies grouping, extra fraction digits, or exponent notation", () => {
    const pill = formatMoonshotPill(
      balance({ available_balance: 12345.678901 }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(pill).toBe("$12345.68")
    expect(pill).not.toContain(",")
    expect(pill).not.toContain(" ")
    const huge = formatMoonshotPill(balance({ available_balance: 1e21 }), MOONSHOT_AI_GLOBAL)
    expect(huge).toBe("$1000000000000000000000.00")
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
    expect(pill).toBe("¥10.00")
  })

  it("re-renders refresh and stale snapshots with the same rounding rule", () => {
    expect(formatMoonshotPill(balance({ available_balance: 19.996 }), MOONSHOT_AI_GLOBAL)).toBe(
      "$20.00",
    )
    expect(formatMoonshotPill(balance({ available_balance: 20.004 }), MOONSHOT_AI_GLOBAL)).toBe(
      "$20.00",
    )
  })

  it("stays on one line and never includes quota or reset concepts", () => {
    const pill = formatMoonshotPill(balance(), MOONSHOT_AI_GLOBAL)
    expect(pill).not.toMatch(/[\r\n]|%|reset|renew|quota|period/i)
  })
})

describe("formatMoonshotDetails", () => {
  it("formats the exact global-platform block with rounded amounts and the sufficiency line", () => {
    const details = formatMoonshotDetails(balance(), MOONSHOT_AI_GLOBAL)

    expect(details).toBe(
      [
        "USD",
        "Available balance: $49.59",
        "Voucher balance: $46.59",
        "Cash balance: $3.00",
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
        "Available balance: ¥49.59",
        "Voucher balance: ¥46.59",
        "Cash balance: ¥3.00",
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
    expect(insufficient).toContain("Available balance: $0.00")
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
    expect(sufficientWithNegativeCash).toContain("Cash balance: -¥2.50")
    expect(sufficientWithNegativeCash).toContain("Sufficient for API calls: Yes")
  })

  it("renders negative amounts with the minus sign before the currency symbol", () => {
    const details = formatMoonshotDetails(
      balance({ voucher_balance: -1, cash_balance: -2.5 }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(details).toContain("Voucher balance: -$1.00")
    expect(details).toContain("Cash balance: -$2.50")
  })

  it("rounds to exactly two decimals without grouping", () => {
    const details = formatMoonshotDetails(
      balance({
        available_balance: 12345.678901,
        voucher_balance: 46.58893,
        cash_balance: 8,
      }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(details).toContain("Available balance: $12345.68")
    expect(details).toContain("Voucher balance: $46.59")
    expect(details).toContain("Cash balance: $8.00")
    expect(details).not.toContain(",")
  })

  it("shows the same available figure as the pill for the same snapshot", () => {
    const snapshot = balance({ available_balance: 12.344 })
    const pill = formatMoonshotPill(snapshot, MOONSHOT_AI_GLOBAL)
    const details = formatMoonshotDetails(snapshot, MOONSHOT_AI_GLOBAL)
    expect(pill).toBe("$12.34")
    expect(details).toContain("Available balance: $12.34")
  })

  it("contains exactly one sufficiency line and exactly three labelled lines", () => {
    const details = formatMoonshotDetails(balance(), MOONSHOT_AI_GLOBAL)
    expect(details.match(/Sufficient for API calls:/g)).toHaveLength(1)
    expect(details.match(/Available balance:/g)).toHaveLength(1)
    expect(details.match(/Voucher balance:/g)).toHaveLength(1)
    expect(details.match(/Cash balance:/g)).toHaveLength(1)
  })
})

describe("displayed-zero verdict alignment", () => {
  it.each([
    ["a reported balance slightly above zero", 0.004, "Insufficient balance", "$0.00", "No"],
    ["a reported balance of exactly zero", 0, "Insufficient balance", "$0.00", "No"],
    ["a reported balance slightly below zero", -0.001, "Insufficient balance", "$0.00", "No"],
    ["a reported balance rounding up to one cent", 0.006, "$0.01", "$0.01", "Yes"],
  ])(
    "aligns pill and modal verdicts with the displayed figure for %s",
    (_name, available, pill, modalAvailable, verdict) => {
      const snapshot = balance({ available_balance: available })
      expect(formatMoonshotPill(snapshot, MOONSHOT_AI_GLOBAL)).toBe(pill)
      const details = formatMoonshotDetails(snapshot, MOONSHOT_AI_GLOBAL)
      expect(details).toContain(`Available balance: ${modalAvailable}`)
      expect(details).toContain(`Sufficient for API calls: ${verdict}`)
    },
  )

  it("never renders a minus sign on a rounded-to-zero negative available balance", () => {
    const details = formatMoonshotDetails(
      balance({ available_balance: -0.001 }),
      MOONSHOT_AI_GLOBAL,
    )
    expect(details).toContain("Available balance: $0.00")
    expect(details).not.toContain("-$")
  })
})
