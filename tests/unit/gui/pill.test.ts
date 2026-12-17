import { describe, expect, it } from "vitest"
import type { SubscriptionState } from "../../../src/core/index"
import { projectPill } from "../../../src/gui/pill"

const now = 1_799_000_000_000

function loadedState(): SubscriptionState {
  return {
    kind: "loaded",
    pillText: "$110.00",
    detailText: "USD\nTotal balance: $110.00",
    lastSuccessAt: now,
  }
}

describe("pill projection", () => {
  it("shows no pill for the hidden state", () => {
    expect(projectPill({ kind: "hidden" })).toBeUndefined()
  })

  it("shows the retrieving state without an activation action", () => {
    const view = projectPill({ kind: "retrieving" })
    expect(view).toMatchObject({ label: "Retrieving data...", icon: "status", openable: false })
  })

  it("shows the adapter pill text for the loaded state as openable", () => {
    const view = projectPill(loadedState())
    expect(view).toMatchObject({ label: "$110.00", icon: "status", openable: true })
    expect(view?.tone).toBeUndefined()
  })

  it("shows the fixed failure label with the danger tone", () => {
    const view = projectPill({
      kind: "failed",
      error: { message: "DeepSeek rate limit reached. Try again later." },
    })
    expect(view).toMatchObject({
      label: "Failed to get data!",
      icon: "circle-x",
      tone: "danger",
      openable: true,
    })
  })

  it("shows retained data with the warning tone for the stale state", () => {
    const view = projectPill({
      kind: "stale",
      pillText: "$75.50",
      detailText: "USD\nTotal balance: $75.50",
      error: { message: "DeepSeek is temporarily unavailable. Try again later." },
      lastSuccessAt: now,
    })
    expect(view).toMatchObject({
      label: "$75.50",
      icon: "circle-exclamation",
      tone: "warning",
      openable: true,
    })
  })
})
