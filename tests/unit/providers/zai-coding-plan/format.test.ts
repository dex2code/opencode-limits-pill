import { describe, expect, it } from "vitest"
import {
  formatZaiCodingPlanDetails,
  formatZaiCodingPlanPill,
  formatZaiCodingPlanTitle,
} from "../../../../src/providers/zai-coding-plan/format.ts"
import type { ZaiCodingPlanUsage } from "../../../../src/providers/zai-coding-plan/usage.ts"
import { decodeZaiCodingPlanUsage } from "../../../../src/providers/zai-coding-plan/usage.ts"
import {
  fiveHourEntry,
  quotaEnvelope,
  TEST_NOW_MS,
  weeklyEntry,
} from "../../../helpers/zai-coding-plan.ts"

function decode(limits?: readonly unknown[], level?: string | undefined): ZaiCodingPlanUsage {
  const result = decodeZaiCodingPlanUsage(quotaEnvelope({ limits, level }))
  if (result.kind !== "usage") throw new Error("fixture must be valid")
  return result.usage
}

describe("Z.AI Coding Plan pill formatting", () => {
  it("shows the reported 5-hour percentage", () => {
    expect(formatZaiCodingPlanPill(decode())).toBe("5h usage: 4%")
  })

  it("renders zero, hundred, and fractional percentages as reported", () => {
    expect(formatZaiCodingPlanPill(decode([fiveHourEntry({ percentage: 0 })]))).toBe("5h usage: 0%")
    expect(formatZaiCodingPlanPill(decode([fiveHourEntry({ percentage: 100 })]))).toBe(
      "5h usage: 100%",
    )
    expect(formatZaiCodingPlanPill(decode([fiveHourEntry({ percentage: 4.5 })]))).toBe(
      "5h usage: 4.5%",
    )
  })

  it("never includes the weekly window, credits, reset times, or subscription name", () => {
    const pill = formatZaiCodingPlanPill(decode())
    expect(pill).not.toMatch(/weekly|credit|reset|window|plan|tier/i)
  })
})

describe("Z.AI Coding Plan subscription title", () => {
  it("maps the recognized tiers to the plan name", () => {
    expect(formatZaiCodingPlanTitle("lite")).toBe("GLM Coding Plan Lite")
    expect(formatZaiCodingPlanTitle("pro")).toBe("GLM Coding Plan Pro")
    expect(formatZaiCodingPlanTitle("max")).toBe("GLM Coding Plan Max")
  })

  it("falls back to the generic plan name for unknown and missing tiers", () => {
    expect(formatZaiCodingPlanTitle("turbo")).toBe("GLM Coding Plan")
    expect(formatZaiCodingPlanTitle(undefined)).toBe("GLM Coding Plan")
    expect(formatZaiCodingPlanTitle("LITE")).toBe("GLM Coding Plan")
  })
})

describe("Z.AI Coding Plan details formatting", () => {
  it("formats the full two-window breakdown with grouped figures and relative resets", () => {
    expect(formatZaiCodingPlanDetails(decode(), TEST_NOW_MS)).toBe(
      [
        "5-hour window",
        "Used: 98 / 2,000 credits (4%)",
        "Resets in 2h 15m (2026-12-14 19:34 UTC)",
        "",
        "Weekly window",
        "Used: 1,757 / 10,000 credits (17%)",
        "Resets in 2d 5h 18m (2026-12-16 22:37 UTC)",
      ].join("\n"),
    )
  })

  it("omits the weekly block entirely when only the 5-hour window is reported", () => {
    const details = formatZaiCodingPlanDetails(decode([fiveHourEntry()]), TEST_NOW_MS)
    expect(details).toBe(
      [
        "5-hour window",
        "Used: 98 / 2,000 credits (4%)",
        "Resets in 2h 15m (2026-12-14 19:34 UTC)",
      ].join("\n"),
    )
    expect(details.endsWith("\n")).toBe(false)
  })

  it("omits the reset line when no reset is scheduled (no usage yet in the window)", () => {
    const details = formatZaiCodingPlanDetails(
      decode([
        fiveHourEntry({
          currentValue: 0,
          remaining: 2000,
          percentage: 0,
          nextResetTime: undefined,
        }),
      ]),
      TEST_NOW_MS,
    )
    expect(details).toBe(["5-hour window", "Used: 0 / 2,000 credits (0%)"].join("\n"))
  })

  it("omits the weekly reset line when no weekly reset is scheduled", () => {
    const details = formatZaiCodingPlanDetails(
      decode([fiveHourEntry(), weeklyEntry({ nextResetTime: undefined })]),
      TEST_NOW_MS,
    )
    const blocks = details.split("\n\n")
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toContain("Resets in")
    expect(blocks[1]).toBe(["Weekly window", "Used: 1,757 / 10,000 credits (17%)"].join("\n"))
  })

  it("keeps blank-line separation when only the weekly window reports a reset", () => {
    const details = formatZaiCodingPlanDetails(
      decode([
        fiveHourEntry({
          currentValue: 0,
          remaining: 2000,
          percentage: 0,
          nextResetTime: undefined,
        }),
        weeklyEntry(),
      ]),
      TEST_NOW_MS,
    )
    expect(details).toBe(
      [
        "5-hour window",
        "Used: 0 / 2,000 credits (0%)",
        "",
        "Weekly window",
        "Used: 1,757 / 10,000 credits (17%)",
        "Resets in 2d 5h 18m (2026-12-16 22:37 UTC)",
      ].join("\n"),
    )
  })

  it("omits zero-valued leading relative units", () => {
    const details = formatZaiCodingPlanDetails(
      decode([fiveHourEntry({ nextResetTime: TEST_NOW_MS + 45 * 60_000 })]),
      TEST_NOW_MS,
    )
    expect(details).toContain("Resets in 45m (")
    expect(details).not.toContain("0h")
    expect(details).not.toContain("0d")
  })

  it("drops the relative part when the reset is less than a minute away or elapsed", () => {
    const soon = formatZaiCodingPlanDetails(
      decode([fiveHourEntry({ nextResetTime: TEST_NOW_MS + 30_000 })]),
      TEST_NOW_MS,
    )
    expect(soon).toContain("Resets: 2026-12-14 17:19 UTC")
    expect(soon).not.toContain("Resets in")

    const elapsed = formatZaiCodingPlanDetails(
      decode([fiveHourEntry({ nextResetTime: TEST_NOW_MS - 5 * 60_000 })]),
      TEST_NOW_MS,
    )
    expect(elapsed).toContain("Resets: 2026-12-14 17:14 UTC")
  })

  it("groups large credit figures without altering the values", () => {
    const details = formatZaiCodingPlanDetails(
      decode([fiveHourEntry({ usage: 1234567, currentValue: 2000.5 })]),
      TEST_NOW_MS,
    )
    expect(details).toContain("Used: 2,000.5 / 1,234,567 credits")
  })

  it("keeps both blocks consistent with one retrieval moment and locale-independent output", () => {
    const details = formatZaiCodingPlanDetails(decode(), TEST_NOW_MS)
    expect(details).toContain("(2026-12-14 19:34 UTC)")
    expect(details).toContain("(2026-12-16 22:37 UTC)")
    expect(details).toMatch(/^[0-9A-Za-z: ()%.,/\n-]+$/)
  })
})
