import { describe, expect, it, vi } from "vitest"
import type { SubscriptionState } from "../../../src/core/index.ts"
import { projectPill } from "../../../src/gui/pill.ts"
import { translate } from "../../helpers/ui.tsx"

const onOpen = vi.fn()
const options = { t: translate, onOpen }

describe("projectPill", () => {
  it("hides the pill", () => {
    expect(projectPill({ kind: "hidden" }, options)).toBeUndefined()
  })

  it("renders the exact retrieving label with no activation", () => {
    const view = projectPill({ kind: "retrieving" }, options)

    expect(view).toEqual({
      label: "Retrieving data...",
      icon: "status",
      title: "Retrieving subscription data",
    })
    expect(view?.run).toBeUndefined()
  })

  it("renders the adapter text for loaded and makes it actionable", () => {
    const state: SubscriptionState = {
      kind: "loaded",
      pillText: "42% left",
      detailText: "Hourly limit",
      lastSuccessAt: 1,
    }
    const view = projectPill(state, options)

    expect(view?.label).toBe("42% left")
    expect(view?.title).toBe("Subscription status")
    expect(view?.tone).toBeUndefined()
    view?.run?.()
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it("keeps long pill text on one line for the host to truncate", () => {
    const long = "x".repeat(1_000)
    const view = projectPill(
      { kind: "loaded", pillText: long, detailText: "detail", lastSuccessAt: 1 },
      options,
    )

    expect(view?.label).toBe(long)
    expect(view?.label).not.toMatch(/[\r\n]/)
  })

  it("renders the exact failed label with a danger tone and action", () => {
    const view = projectPill({ kind: "failed", error: { message: "nope" } }, options)

    expect(view).toEqual({
      label: "Failed to get data!",
      icon: "circle-x",
      tone: "danger",
      title: "Subscription data unavailable",
      run: onOpen,
    })
  })

  it("keeps the adapter text and marks stale with an icon, tone, and accessible title", () => {
    const view = projectPill(
      {
        kind: "stale",
        pillText: "42% left",
        detailText: "Hourly limit",
        error: { message: "timeout" },
        lastSuccessAt: 1,
      },
      options,
    )

    expect(view).toEqual({
      label: "42% left",
      icon: "circle-exclamation",
      tone: "warning",
      title: "Subscription status (stale)",
      run: onOpen,
    })
  })
})
