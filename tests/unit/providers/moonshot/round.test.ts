import { describe, expect, it } from "vitest"
import { roundToHundredths } from "../../../../src/providers/moonshot/round.ts"

describe("roundToHundredths", () => {
  it.each<[string, number, string, boolean]>([
    ["spec input example", 2.123456, "2.12", true],
    ["documented example figure", 49.58894, "49.59", true],
    ["third decimal four keeps the hundredth", 3.1449, "3.14", true],
    ["exact half rounds away from zero", 2.125, "2.13", true],
    ["binary-artifact half rounds away from zero on the decimal", 2.675, "2.68", true],
    ["binary-artifact half below one", 1.005, "1.01", true],
    ["above half with a tail", 2.1350001, "2.14", true],
    ["above half at the third digit", 2.1250001, "2.13", true],
    ["negative half rounds away from zero", -2.125, "-2.13", false],
    ["negative binary-artifact half", -2.675, "-2.68", false],
    ["negative amount with trailing zero", -2.5, "-2.50", false],
    ["trailing zero kept", 2.1, "2.10", true],
    ["one-digit integer", 3, "3.00", true],
    ["documented integer voucher figure", 8, "8.00", true],
    ["above zero rounds up to one cent", 0.006, "0.01", true],
    ["carry into the integer part", 999.995, "1000.00", true],
    ["carry across every digit", 99.995, "100.00", true],
    ["carry past one cent", 0.099, "0.10", true],
    ["refresh example figure", 20.004, "20.00", true],
    ["below half rounds down to zero", 0.004, "0.00", false],
    ["exact half of a cent rounds up away from zero", 0.005, "0.01", true],
    ["exactly zero", 0, "0.00", false],
    ["negative zero input", -0, "0.00", false],
    ["negative above-half rounds to zero and drops the minus", -0.001, "0.00", false],
    ["negative below-half rounds to zero", -0.004, "0.00", false],
    ["tiny positive magnitude in exponent notation", 1.5e-7, "0.00", false],
    ["tiny negative magnitude in exponent notation", -1.5e-7, "0.00", false],
    ["huge magnitude in exponent notation", 1e21, "1000000000000000000000.00", true],
    ["huge negative magnitude", -1e21, "-1000000000000000000000.00", false],
  ])("rounds $0: $1 → $2", (_name, amount, display, isPositive) => {
    const rounded = roundToHundredths(amount)
    expect(rounded.display).toBe(display)
    expect(rounded.isPositive).toBe(isPositive)
  })

  it("always renders exactly two fractional digits without grouping or exponent notation", () => {
    for (const amount of [
      -3.2, -1.005, -0.001, -0, 0, 0.004, 1.005, 2.675, 12.345, 12345.678901, 9.999, 1e15, 1e21,
    ]) {
      const rounded = roundToHundredths(amount)
      expect(rounded.display).toMatch(/^-?\d+\.\d{2}$/)
      expect(rounded.display).not.toMatch(/[,\s]|\d(e|\.\d{3})/i)
    }
  })

  it("never renders a minus sign on a rounded-to-zero amount", () => {
    for (const amount of [-0.001, -0.004, -0.004999, -0]) {
      expect(roundToHundredths(amount).display).toBe("0.00")
    }
  })

  it("reports isPositive exactly when the rounded value is strictly positive", () => {
    for (const amount of [-2.125, -0.001, -0, 0, 0.004, 0.006, 2.125, 1e21]) {
      const rounded = roundToHundredths(amount)
      expect(rounded.isPositive).toBe(
        !rounded.display.startsWith("-") && rounded.display !== "0.00",
      )
    }
  })
})
