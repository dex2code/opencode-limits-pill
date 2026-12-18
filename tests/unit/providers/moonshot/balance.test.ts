import { describe, expect, it } from "vitest"
import {
  decodeMoonshotBalance,
  type MoonshotBalance,
  type MoonshotBalanceDecodeResult,
} from "../../../../src/providers/moonshot/balance.ts"
import { balanceResponse, wireBalance } from "../../../helpers/moonshot.ts"

function balanceOf(result: MoonshotBalanceDecodeResult): MoonshotBalance {
  if (result.kind !== "balance") throw new Error(`expected balance, got ${result.kind}`)
  return result.balance
}

describe("decodeMoonshotBalance", () => {
  it("decodes the documented example response preserving reported values", () => {
    const result = decodeMoonshotBalance(balanceResponse())

    expect(result).toEqual({
      kind: "balance",
      balance: { availableBalance: 49.58894, voucherBalance: 46.58893, cashBalance: 3.00001 },
    })
  })

  it.each([
    ["zero", wireBalance({ available_balance: 0 })],
    ["negative", wireBalance({ available_balance: -12.5 })],
  ])("accepts an %s available balance and carries it as reported", (_name, figures) => {
    const result = decodeMoonshotBalance(balanceResponse(figures))

    expect(balanceOf(result).availableBalance).toBe(figures.available_balance)
  })

  it("accepts negative voucher and cash balances as valid data", () => {
    const result = decodeMoonshotBalance(
      balanceResponse({ voucher_balance: -5, cash_balance: -2.5 }),
    )

    expect(balanceOf(result).voucherBalance).toBe(-5)
    expect(balanceOf(result).cashBalance).toBe(-2.5)
  })

  it("accepts negative cash alongside a positive available balance", () => {
    const result = decodeMoonshotBalance(
      balanceResponse({ available_balance: 10, cash_balance: -2.5 }),
    )

    expect(result).toEqual({
      kind: "balance",
      balance: { availableBalance: 10, voucherBalance: 46.58893, cashBalance: -2.5 },
    })
  })

  it("ignores the undocumented scode and status fields and unknown payload fields", () => {
    const result = decodeMoonshotBalance({
      ...balanceResponse(),
      scode: "0x2100016",
      status: false,
      unknown_top: "ignored",
    })

    expect(balanceOf(result)).toEqual({
      availableBalance: 49.58894,
      voucherBalance: 46.58893,
      cashBalance: 3.00001,
    })
  })

  it("ignores unknown fields inside data", () => {
    const result = decodeMoonshotBalance({
      code: 0,
      data: { ...wireBalance(), unknown_inner: 42 },
    })

    expect(balanceOf(result)).toEqual({
      availableBalance: 49.58894,
      voucherBalance: 46.58893,
      cashBalance: 3.00001,
    })
  })

  it("reports a non-zero validated envelope code as the provider-error result", () => {
    expect(decodeMoonshotBalance(balanceResponse({}, { code: 7 }))).toEqual({
      kind: "providerError",
      code: 7,
    })
    expect(decodeMoonshotBalance(balanceResponse({}, { code: 999_999 }))).toEqual({
      kind: "providerError",
      code: 999_999,
    })
  })

  it.each([
    ["negative number", -1],
    ["fractional number", 0.5],
    ["numeric string", "0"],
    ["boolean", true],
    ["null", null],
    ["out-of-range number", 1_000_000],
  ])("maps a %s code to the malformed result", (_name, code) => {
    expect(decodeMoonshotBalance({ ...balanceResponse(), code })).toEqual({ kind: "malformed" })
  })

  it("maps a missing code to the malformed result", () => {
    const response: Record<string, unknown> = { ...balanceResponse() }
    delete response.code
    expect(decodeMoonshotBalance(response)).toEqual({ kind: "malformed" })
  })

  it.each([
    ["missing data", { data: undefined }],
    ["null data", { data: null }],
    ["array data", { data: [wireBalance()] }],
    ["string data", { data: "balance" }],
    ["number data", { data: 42 }],
  ])("rejects a %s", (_name, override) => {
    expect(decodeMoonshotBalance({ ...balanceResponse(), ...override })).toEqual({
      kind: "malformed",
    })
  })

  it.each(["available_balance", "voucher_balance", "cash_balance"] as const)(
    "rejects a string %s because amounts are JSON numbers",
    (field) => {
      const data: Record<string, unknown> = { ...wireBalance(), [field]: "49.58894" }
      expect(decodeMoonshotBalance({ code: 0, data })).toEqual({ kind: "malformed" })
    },
  )

  it.each(["available_balance", "voucher_balance", "cash_balance"] as const)(
    "rejects a missing %s",
    (field) => {
      const data: Record<string, unknown> = { ...wireBalance() }
      delete data[field]
      expect(decodeMoonshotBalance({ code: 0, data })).toEqual({ kind: "malformed" })
    },
  )

  it.each(["available_balance", "voucher_balance", "cash_balance"] as const)(
    "rejects a non-finite %s",
    (field) => {
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        const data: Record<string, unknown> = { ...wireBalance(), [field]: value }
        expect(decodeMoonshotBalance({ code: 0, data })).toEqual({ kind: "malformed" })
      }
    },
  )

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["array", []],
    ["string", "balance"],
    ["number", 42],
    ["boolean", true],
  ])("rejects a non-object top-level value: %s", (_name, value) => {
    expect(decodeMoonshotBalance(value)).toEqual({ kind: "malformed" })
  })

  it("maps the success code with unusable figures to the malformed result, never an error code", () => {
    expect(decodeMoonshotBalance({ code: 0, data: { available_balance: "49.58894" } })).toEqual({
      kind: "malformed",
    })
  })
})
