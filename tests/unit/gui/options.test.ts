import { describe, expect, it } from "vitest"
import { DEFAULT_REFRESH_INTERVAL_SECONDS } from "../../../src/core/index"
import { configuredIntervalSeconds } from "../../../src/gui/ports"

describe("configuredIntervalSeconds", () => {
  it("accepts whole seconds within the 30–3600 domain", () => {
    expect(configuredIntervalSeconds({ refreshIntervalSeconds: 30 })).toBe(30)
    expect(configuredIntervalSeconds({ refreshIntervalSeconds: 90 })).toBe(90)
    expect(configuredIntervalSeconds({ refreshIntervalSeconds: 3600 })).toBe(3600)
  })

  it("silently normalizes missing and invalid values to the default 180", () => {
    expect(configuredIntervalSeconds({})).toBe(DEFAULT_REFRESH_INTERVAL_SECONDS)
    const invalid: readonly unknown[] = [undefined, null, "45", 45.5, 0, -10, 20, 4000, Number.NaN]
    for (const value of invalid) {
      expect(configuredIntervalSeconds({ refreshIntervalSeconds: value })).toBe(
        DEFAULT_REFRESH_INTERVAL_SECONDS,
      )
    }
  })
})
