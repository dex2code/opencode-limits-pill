import { describe, expect, it } from "vitest"
import {
  decodeListProvidersOutput,
  decodeProviderStatusResult,
  GENERIC_FAILURE_MESSAGE,
  genericFailureResult,
} from "../../../src/core/index.ts"

describe("provider status decoding", () => {
  it("accepts a loaded result with non-empty single-line pill text", () => {
    expect(
      decodeProviderStatusResult({
        status: "loaded",
        pillText: "42% left",
        detailText: "Hourly limit: 42% remaining\nResets in 35 minutes",
      }),
    ).toEqual({
      status: "loaded",
      pillText: "42% left",
      detailText: "Hourly limit: 42% remaining\nResets in 35 minutes",
    })
  })

  it("carries an adapter-supplied single-line detail title through the decode", () => {
    expect(
      decodeProviderStatusResult({
        status: "loaded",
        pillText: "5h usage: 4%",
        detailText: "5-hour window",
        detailTitle: "GLM Coding Plan Lite",
      }),
    ).toEqual({
      status: "loaded",
      pillText: "5h usage: 4%",
      detailText: "5-hour window",
      detailTitle: "GLM Coding Plan Lite",
    })
  })

  it("rejects empty, whitespace-only, multiline, and non-string detail titles", () => {
    expect(
      decodeProviderStatusResult({
        status: "loaded",
        pillText: "42%",
        detailText: "detail",
        detailTitle: "",
      }),
    ).toBeUndefined()
    expect(
      decodeProviderStatusResult({
        status: "loaded",
        pillText: "42%",
        detailText: "detail",
        detailTitle: "  ",
      }),
    ).toBeUndefined()
    expect(
      decodeProviderStatusResult({
        status: "loaded",
        pillText: "42%",
        detailText: "detail",
        detailTitle: "two\nlines",
      }),
    ).toBeUndefined()
    expect(
      decodeProviderStatusResult({
        status: "loaded",
        pillText: "42%",
        detailText: "detail",
        detailTitle: 42,
      }),
    ).toBeUndefined()
  })

  it("accepts failed results with an optional code", () => {
    expect(
      decodeProviderStatusResult({
        status: "failed",
        error: { message: "Provider timeout", code: "timeout" },
      }),
    ).toEqual({ status: "failed", error: { message: "Provider timeout", code: "timeout" } })
  })

  it("keeps an empty failed message so the dialog can apply the fixed fallback", () => {
    expect(decodeProviderStatusResult({ status: "failed", error: { message: "" } })).toEqual({
      status: "failed",
      error: { message: "" },
    })
  })

  it("accepts unsupported", () => {
    expect(decodeProviderStatusResult({ status: "unsupported" })).toEqual({ status: "unsupported" })
  })

  it("rejects empty, whitespace-only, and multiline display text", () => {
    expect(
      decodeProviderStatusResult({ status: "loaded", pillText: "", detailText: "detail" }),
    ).toBeUndefined()
    expect(
      decodeProviderStatusResult({ status: "loaded", pillText: "  ", detailText: "detail" }),
    ).toBeUndefined()
    expect(
      decodeProviderStatusResult({ status: "loaded", pillText: "42%", detailText: "  " }),
    ).toBeUndefined()
    expect(
      decodeProviderStatusResult({ status: "loaded", pillText: "42%\nleft", detailText: "detail" }),
    ).toBeUndefined()
  })

  it("rejects malformed results", () => {
    expect(decodeProviderStatusResult(null)).toBeUndefined()
    expect(decodeProviderStatusResult({ status: "other" })).toBeUndefined()
    expect(decodeProviderStatusResult({ status: "loaded" })).toBeUndefined()
    expect(decodeProviderStatusResult({ status: "failed" })).toBeUndefined()
    expect(decodeProviderStatusResult({ status: "failed", error: { message: 1 } })).toBeUndefined()
    expect(
      decodeProviderStatusResult({ status: "failed", error: { message: "x", code: 1 } }),
    ).toBeUndefined()
  })

  it("decodes the provider catalog", () => {
    expect(decodeListProvidersOutput({ providerIDs: ["a", "b"] })).toEqual({
      providerIDs: ["a", "b"],
    })
    expect(decodeListProvidersOutput({ providerIDs: ["a", 1] })).toBeUndefined()
    expect(decodeListProvidersOutput({})).toBeUndefined()
    expect(decodeListProvidersOutput(null)).toBeUndefined()
  })

  it("uses the fixed generic failure result", () => {
    expect(genericFailureResult()).toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })
    expect(GENERIC_FAILURE_MESSAGE).toBe("Subscription data could not be retrieved.")
  })
})
