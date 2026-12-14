import { describe, expect, it } from "vitest"
import {
  DEFAULT_REFRESH_INTERVAL_SECONDS,
  isValidRefreshInterval,
  normalizeRefreshIntervalSeconds,
  normalizeRefreshSettings,
  parseRefreshInterval,
} from "../../../src/core/index.ts"

describe("refresh settings", () => {
  it("defaults to 180 seconds", () => {
    expect(DEFAULT_REFRESH_INTERVAL_SECONDS).toBe(180)
    expect(normalizeRefreshSettings(undefined)).toEqual({ refreshIntervalSeconds: 180 })
    expect(normalizeRefreshSettings({})).toEqual({ refreshIntervalSeconds: 180 })
    expect(normalizeRefreshSettings({ refreshIntervalSeconds: "60" })).toEqual({
      refreshIntervalSeconds: 180,
    })
  })

  it("accepts the inclusive 30–3600 range", () => {
    expect(parseRefreshInterval("30")).toEqual({ ok: true, seconds: 30 })
    expect(parseRefreshInterval("180")).toEqual({ ok: true, seconds: 180 })
    expect(parseRefreshInterval("3600")).toEqual({ ok: true, seconds: 3600 })
    expect(parseRefreshInterval(" 60 ")).toEqual({ ok: true, seconds: 60 })
  })

  it("rejects empty, fractional, non-numeric, and out-of-range values", () => {
    expect(parseRefreshInterval("")).toEqual({ ok: false, reason: "empty" })
    expect(parseRefreshInterval("  ")).toEqual({ ok: false, reason: "empty" })
    expect(parseRefreshInterval("1.5")).toEqual({ ok: false, reason: "not-an-integer" })
    expect(parseRefreshInterval("abc")).toEqual({ ok: false, reason: "not-an-integer" })
    expect(parseRefreshInterval("1e2")).toEqual({ ok: false, reason: "not-an-integer" })
    expect(parseRefreshInterval("-30")).toEqual({ ok: false, reason: "not-an-integer" })
    expect(parseRefreshInterval("29")).toEqual({ ok: false, reason: "out-of-range" })
    expect(parseRefreshInterval("0")).toEqual({ ok: false, reason: "out-of-range" })
    expect(parseRefreshInterval("3601")).toEqual({ ok: false, reason: "out-of-range" })
  })

  it("validates and normalizes stored numbers", () => {
    expect(isValidRefreshInterval(180)).toBe(true)
    expect(isValidRefreshInterval(30)).toBe(true)
    expect(isValidRefreshInterval(3600)).toBe(true)
    expect(isValidRefreshInterval(29)).toBe(false)
    expect(isValidRefreshInterval(3601)).toBe(false)
    expect(isValidRefreshInterval(1.5)).toBe(false)
    expect(isValidRefreshInterval("180")).toBe(false)
    expect(normalizeRefreshIntervalSeconds(60)).toBe(60)
    expect(normalizeRefreshIntervalSeconds(5)).toBe(180)
    expect(normalizeRefreshIntervalSeconds(undefined)).toBe(180)
  })
})
