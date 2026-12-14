import { describe, expect, it } from "vitest"
import {
  type DeepSeekBalance,
  decodeDeepSeekBalance,
} from "../../../../src/providers/deepseek/balance.ts"
import { balanceResponse, wireEntry } from "../../../helpers/deepseek.ts"

describe("decodeDeepSeekBalance", () => {
  it("decodes a sufficient USD balance while preserving reported strings", () => {
    const result = decodeDeepSeekBalance(balanceResponse([wireEntry()], true))

    expect(result).toEqual<DeepSeekBalance>({
      isAvailable: true,
      entries: [
        {
          currency: "USD",
          totalBalance: "110.00",
          grantedBalance: "10.00",
          toppedUpBalance: "100.00",
        },
      ],
    })
  })

  it("preserves CNY, multiple currencies, and response order", () => {
    const result = decodeDeepSeekBalance(
      balanceResponse(
        [
          wireEntry({
            currency: "CNY",
            total_balance: "50.00",
            granted_balance: "0.00",
            topped_up_balance: "50.00",
          }),
          wireEntry({
            currency: "USD",
            total_balance: "110.00",
            granted_balance: "10.00",
            topped_up_balance: "100.00",
          }),
        ],
        true,
      ),
    )

    expect(result).toEqual({
      isAvailable: true,
      entries: [
        {
          currency: "CNY",
          totalBalance: "50.00",
          grantedBalance: "0.00",
          toppedUpBalance: "50.00",
        },
        {
          currency: "USD",
          totalBalance: "110.00",
          grantedBalance: "10.00",
          toppedUpBalance: "100.00",
        },
      ],
    })
  })

  it("accepts other valid three-letter currencies", () => {
    expect(
      decodeDeepSeekBalance(
        balanceResponse([
          wireEntry({
            currency: "EUR",
            total_balance: "12.00",
            granted_balance: "2.00",
            topped_up_balance: "10.00",
          }),
        ]),
      )?.entries[0]?.currency,
    ).toBe("EUR")
  })

  it("keeps is_available false and reported positive amounts unchanged", () => {
    const result = decodeDeepSeekBalance(balanceResponse([wireEntry()], false))

    expect(result).toEqual({
      isAvailable: false,
      entries: [
        {
          currency: "USD",
          totalBalance: "110.00",
          grantedBalance: "10.00",
          toppedUpBalance: "100.00",
        },
      ],
    })
  })

  it("keeps a sufficient zero balance as reported", () => {
    const result = decodeDeepSeekBalance(
      balanceResponse([
        wireEntry({
          total_balance: "0.00",
          granted_balance: "0.00",
          topped_up_balance: "0.00",
        }),
      ]),
    )

    expect(result?.isAvailable).toBe(true)
    expect(result?.entries[0]?.totalBalance).toBe("0.00")
  })

  it("does not recalculate a mismatched total or alter decimal precision", () => {
    const result = decodeDeepSeekBalance(
      balanceResponse([
        wireEntry({
          total_balance: "12.3450",
          granted_balance: "1.000",
          topped_up_balance: "2.00",
        }),
      ]),
    )

    expect(result?.entries[0]).toEqual({
      currency: "USD",
      totalBalance: "12.3450",
      grantedBalance: "1.000",
      toppedUpBalance: "2.00",
    })
  })

  it("ignores unknown extra properties on the response and entries", () => {
    const result = decodeDeepSeekBalance({
      is_available: true,
      extra: "ignored",
      balance_infos: [{ ...wireEntry(), extra_entry: "ignored" }],
    })

    expect(result?.entries[0]?.totalBalance).toBe("110.00")
  })

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["array", []],
    ["string", "balance"],
    ["number", 42],
  ])("rejects a non-object top-level value: %s", (_name, value) => {
    expect(decodeDeepSeekBalance(value)).toBeUndefined()
  })

  it.each([
    ["missing is_available", { balance_infos: [wireEntry()] }],
    ["non-boolean is_available", { is_available: "true", balance_infos: [wireEntry()] }],
    ["missing balance_infos", { is_available: true }],
    ["non-array balance_infos", { is_available: true, balance_infos: {} }],
    ["empty balance_infos", { is_available: true, balance_infos: [] }],
  ])("rejects malformed top-level response: %s", (_name, value) => {
    expect(decodeDeepSeekBalance(value)).toBeUndefined()
  })

  it.each([
    ["null entry", null],
    ["array entry", []],
    ["string entry", "USD"],
  ])("rejects a non-object entry: %s", (_name, entry) => {
    expect(decodeDeepSeekBalance({ is_available: true, balance_infos: [entry] })).toBeUndefined()
  })

  it.each(["currency", "total_balance", "granted_balance", "topped_up_balance"] as const)(
    "rejects an entry missing %s",
    (field) => {
      const entry: Record<string, unknown> = { ...wireEntry() }
      delete entry[field]
      expect(decodeDeepSeekBalance({ is_available: true, balance_infos: [entry] })).toBeUndefined()
    },
  )

  it.each([
    ["number", 12],
    ["null", null],
    ["boolean", true],
    ["object", {}],
  ])("rejects a non-string amount: %s", (_name, amount) => {
    const entry = { ...wireEntry(), total_balance: amount }
    expect(decodeDeepSeekBalance({ is_available: true, balance_infos: [entry] })).toBeUndefined()
  })

  it.each([
    "",
    " ",
    " 1.00",
    "1.00 ",
    "1,00",
    "-1.00",
    "+1.00",
    "1e3",
    "1.",
    ".50",
    "NaN",
    "Infinity",
    "--1",
  ])("rejects malformed or negative amount %j", (amount) => {
    for (const field of ["total_balance", "granted_balance", "topped_up_balance"] as const) {
      const entry = { ...wireEntry(), [field]: amount }
      expect(decodeDeepSeekBalance({ is_available: true, balance_infos: [entry] })).toBeUndefined()
    }
  })

  it.each(["", "usd", "US", "USDD", "U1D", " USD", "USD ", "US$"])(
    "rejects invalid currency code %j",
    (currency) => {
      const entry = { ...wireEntry(), currency }
      expect(decodeDeepSeekBalance({ is_available: true, balance_infos: [entry] })).toBeUndefined()
    },
  )

  it("rejects duplicate currency entries", () => {
    expect(
      decodeDeepSeekBalance(
        balanceResponse([wireEntry({ currency: "USD" }), wireEntry({ currency: "USD" })], true),
      ),
    ).toBeUndefined()
  })
})
