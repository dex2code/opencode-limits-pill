import { describe, expect, it } from "vitest"
import { decodeZaiCodingPlanUsage } from "../../../../src/providers/zai-coding-plan/usage.ts"
import {
  fiveHourEntry,
  liveQuotaResponse,
  liveQuotaResponseBeforeFirstUsage,
  quotaEnvelope,
  quotaFailureEnvelope,
  weeklyEntry,
} from "../../../helpers/zai-coding-plan.ts"

function failureOf(value: unknown): string | undefined {
  const result = decodeZaiCodingPlanUsage(value)
  return result.kind === "failure" ? result.failure : undefined
}

describe("decodeZaiCodingPlanUsage envelope rules", () => {
  it("decodes the live-shape response into the domain model with mapped wire names", () => {
    const result = decodeZaiCodingPlanUsage(liveQuotaResponse())
    if (result.kind !== "usage") throw new Error("expected usage")
    expect(result.usage.tier).toBe("lite")
    expect(result.usage.fiveHourWindow).toEqual({
      allowanceCredits: 2000,
      usedCredits: 98,
      remainingCredits: 1901,
      usedPercentage: 4,
      nextResetAt: fiveHourEntry().nextResetTime,
    })
    expect(result.usage.weeklyWindow).toEqual({
      allowanceCredits: 10000,
      usedCredits: 1757,
      remainingCredits: 8242,
      usedPercentage: 17,
      nextResetAt: weeklyEntry().nextResetTime,
    })
  })

  it("classifies key rejection (code 1000) and plan-less keys (code 1113) inside HTTP 200", () => {
    expect(failureOf(quotaFailureEnvelope(1000))).toBe("credentialRejected")
    expect(failureOf(quotaFailureEnvelope(1113))).toBe("noPlan")
  })

  it("recognizes the documented failure codes even when the success flag contradicts them", () => {
    expect(failureOf({ success: true, code: 1000 })).toBe("credentialRejected")
    expect(failureOf({ success: true, code: 1113 })).toBe("noPlan")
  })

  it("reports any other validated envelope code as the code-bearing provider-error failure", () => {
    expect(decodeZaiCodingPlanUsage(quotaFailureEnvelope(999))).toEqual({
      kind: "failure",
      failure: "providerErrorCode",
      code: 999,
    })
    expect(failureOf({ success: true, code: 500 })).toBe("providerErrorCode")
    expect(failureOf({ success: true, code: 0 })).toBe("providerErrorCode")
    expect(failureOf({ success: true, code: 999_999 })).toBe("providerErrorCode")
  })

  it("maps non-validated, out-of-range, and success codes to the frozen structural failure", () => {
    expect(failureOf({ success: false, code: "1000" })).toBe("unexpectedResponse")
    expect(failureOf({ success: true, code: "200" })).toBe("unexpectedResponse")
    expect(failureOf({ success: true, code: 1.5 })).toBe("unexpectedResponse")
    expect(failureOf({ success: true, code: -1 })).toBe("unexpectedResponse")
    expect(failureOf({ success: true, code: 1_000_000 })).toBe("unexpectedResponse")
    expect(failureOf({ success: true })).toBe("unexpectedResponse")
    expect(failureOf(null)).toBe("unexpectedResponse")
    expect(failureOf("ok")).toBe("unexpectedResponse")
    expect(failureOf([])).toBe("unexpectedResponse")
  })

  it("requires a plain object data payload with a non-empty limits array", () => {
    expect(failureOf({ success: true, code: 200 })).toBe("unexpectedResponse")
    expect(failureOf({ success: true, code: 200, data: "x" })).toBe("unexpectedResponse")
    expect(failureOf({ success: true, code: 200, data: {} })).toBe("unexpectedResponse")
    expect(failureOf(quotaEnvelope({ limits: [] }))).toBe("unexpectedResponse")
    expect(failureOf({ success: true, code: 200, data: { level: "lite", limits: "nope" } })).toBe(
      "unexpectedResponse",
    )
  })

  it("preserves an unknown tier string and rejects a non-string level", () => {
    const unknownTier = decodeZaiCodingPlanUsage(quotaEnvelope({ level: "turbo" }))
    if (unknownTier.kind !== "usage") throw new Error("expected usage")
    expect(unknownTier.usage.tier).toBe("turbo")

    const absentTier = decodeZaiCodingPlanUsage(quotaEnvelope({ level: undefined }))
    if (absentTier.kind !== "usage") throw new Error("expected usage")
    expect(absentTier.usage.tier).toBeUndefined()

    expect(failureOf(quotaEnvelope({ level: 42 } as never))).toBe("unexpectedResponse")
  })
})

describe("decodeZaiCodingPlanUsage entry rules", () => {
  it("accepts a response with only the mandatory 5-hour window", () => {
    const result = decodeZaiCodingPlanUsage(quotaEnvelope({ limits: [fiveHourEntry()] }))
    if (result.kind !== "usage") throw new Error("expected usage")
    expect(result.usage.fiveHourWindow.usedCredits).toBe(98)
    expect(result.usage.weeklyWindow).toBeUndefined()
  })

  it("accepts the live no-usage-yet response whose 5-hour entry has no reset instant", () => {
    const result = decodeZaiCodingPlanUsage(liveQuotaResponseBeforeFirstUsage())
    if (result.kind !== "usage") throw new Error("expected usage")
    expect(result.usage.tier).toBe("lite")
    expect(result.usage.fiveHourWindow).toEqual({
      allowanceCredits: 2000,
      usedCredits: 0,
      remainingCredits: 2000,
      usedPercentage: 0,
      nextResetAt: undefined,
    })
    expect(result.usage.weeklyWindow).toEqual({
      allowanceCredits: 10000,
      usedCredits: 1281,
      remainingCredits: 8718,
      usedPercentage: 12,
      nextResetAt: 1798905316983,
    })
  })

  it("accepts a weekly window with no reset instant (no weekly reset scheduled)", () => {
    const result = decodeZaiCodingPlanUsage(
      quotaEnvelope({ limits: [fiveHourEntry(), weeklyEntry({ nextResetTime: undefined })] }),
    )
    if (result.kind !== "usage") throw new Error("expected usage")
    expect(result.usage.fiveHourWindow.nextResetAt).toBeDefined()
    expect(result.usage.weeklyWindow?.nextResetAt).toBeUndefined()
  })

  it("ignores unrecognized entry kinds and window pairs", () => {
    const legacy = { type: "TOKENS_LIMIT", unit: 3, number: 5, tokens: 100 }
    const otherWindow = { type: "CREDIT_LIMIT", unit: 7, number: 1, usage: 1 }
    const result = decodeZaiCodingPlanUsage(
      quotaEnvelope({ limits: [legacy, otherWindow, fiveHourEntry()] }),
    )
    if (result.kind !== "usage") throw new Error("expected usage")
    expect(result.usage.fiveHourWindow.usedCredits).toBe(98)
    expect(result.usage.weeklyWindow).toBeUndefined()
  })

  it("fails when the mandatory 5-hour window is missing, duplicated, or damaged", () => {
    expect(failureOf(quotaEnvelope({ limits: [weeklyEntry()] }))).toBe("unexpectedResponse")
    expect(failureOf(quotaEnvelope({ limits: [fiveHourEntry(), fiveHourEntry()] }))).toBe(
      "unexpectedResponse",
    )
    expect(failureOf(quotaEnvelope({ limits: [fiveHourEntry({ percentage: -1 })] }))).toBe(
      "unexpectedResponse",
    )
    expect(failureOf(quotaEnvelope({ limits: [{ ...fiveHourEntry(), currentValue: "98" }] }))).toBe(
      "unexpectedResponse",
    )
    expect(
      failureOf(quotaEnvelope({ limits: [{ ...fiveHourEntry(), nextResetTime: Number.NaN }] })),
    ).toBe("unexpectedResponse")
    expect(
      failureOf(quotaEnvelope({ limits: [{ ...fiveHourEntry(), nextResetTime: null }] })),
    ).toBe("unexpectedResponse")
    expect(
      failureOf(
        quotaEnvelope({
          limits: [
            fiveHourEntry(),
            fiveHourEntry({ usage: 2000, currentValue: 99 }),
            weeklyEntry(),
          ],
        }),
      ),
    ).toBe("unexpectedResponse")
  })

  it("fails when a recognized weekly window is duplicated or damaged", () => {
    expect(
      failureOf(quotaEnvelope({ limits: [fiveHourEntry(), weeklyEntry(), weeklyEntry()] })),
    ).toBe("unexpectedResponse")
    expect(
      failureOf(
        quotaEnvelope({ limits: [fiveHourEntry(), { ...weeklyEntry(), remaining: undefined }] }),
      ),
    ).toBe("unexpectedResponse")
  })

  it("ignores non-object entries and unknown extra fields everywhere", () => {
    const noisy: Record<string, unknown> = {
      ...quotaEnvelope({ limits: [fiveHourEntry(), weeklyEntry()] }),
      extraTopLevel: "ignored",
    }
    noisy.data = { ...((noisy.data as Record<string, unknown>) ?? {}), extraData: true }
    const result = decodeZaiCodingPlanUsage(noisy)
    if (result.kind !== "usage") throw new Error("expected usage")
    expect(result.usage.tier).toBe("lite")
  })

  it("displays out-of-range reported values instead of failing", () => {
    const result = decodeZaiCodingPlanUsage(
      quotaEnvelope({
        limits: [
          fiveHourEntry({ percentage: 120, currentValue: 2500, remaining: 0 }),
          weeklyEntry({ percentage: 4.5 }),
        ],
      }),
    )
    if (result.kind !== "usage") throw new Error("expected usage")
    expect(result.usage.fiveHourWindow.usedPercentage).toBe(120)
    expect(result.usage.fiveHourWindow.usedCredits).toBe(2500)
    expect(result.usage.weeklyWindow?.usedPercentage).toBe(4.5)
  })
})
