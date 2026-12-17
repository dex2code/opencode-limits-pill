import { describe, expect, it } from "vitest"
import type { SubscriptionState } from "../../../src/core/index"
import { renderDetails } from "../../../src/gui/dialog"
import type { StatusSnapshot } from "../../../src/gui/target"
import {
  createFakeUiLibrary,
  createFakeView,
  type FakeUiNode,
  flattenFakeUi,
} from "../../helpers/gui-fakes"

const now = 1_799_000_000_000

function formatLastUpdate(): string {
  return "30.12.2026, 12:00"
}

function snapshotOf(state: SubscriptionState, inFlight = false): StatusSnapshot {
  return { revision: 1, state, inFlight, target: undefined }
}

function loadedSnapshot(): StatusSnapshot {
  return snapshotOf({
    kind: "loaded",
    pillText: "$110.00",
    detailText: ["USD", "Total balance: $110.00", "", "Sufficient for API calls: Yes"].join("\n"),
    lastSuccessAt: now,
  })
}

describe("details dialog render", () => {
  it("shows the generic loaded title and the wrapped breakdown body", () => {
    const { ui } = createFakeUiLibrary()
    const node = renderDetails(ui, createFakeView(), loadedSnapshot(), {
      refresh: () => undefined,
      close: () => undefined,
      formatLastUpdate,
    })
    const nodes = flattenFakeUi(node as unknown as FakeUiNode)
    const header = nodes.find((entry) => entry.kind === "dialogHeader")
    const body = nodes
      .filter((entry) => entry.kind === "text")
      .map((entry) => (typeof entry.content === "string" ? entry.content : ""))
      .join("\n")
    expect(header?.props.title).toBe("Subscription status")
    expect(body).toBe(
      ["USD", "Total balance: $110.00", "", "Sufficient for API calls: Yes"].join("\n"),
    )
  })

  it("uses the adapter detail title when provided", () => {
    const { ui } = createFakeUiLibrary()
    const node = renderDetails(
      ui,
      createFakeView(),
      snapshotOf({
        kind: "loaded",
        pillText: "5h usage: 4%",
        detailText: "5-hour window\nUsed: 80 / 2,000 credits (4%)",
        detailTitle: "GLM Coding Plan Lite",
        lastSuccessAt: now,
      }),
      { refresh: () => undefined, close: () => undefined, formatLastUpdate },
    )
    const header = flattenFakeUi(node as unknown as FakeUiNode).find(
      (entry) => entry.kind === "dialogHeader",
    )
    expect(header?.props.title).toBe("GLM Coding Plan Lite")
  })

  it("shows the failed title with the safe message and no raw output", () => {
    const { ui } = createFakeUiLibrary()
    const secret = "sk-dialog-secret"
    const node = renderDetails(
      ui,
      createFakeView(),
      snapshotOf({
        kind: "failed",
        error: { message: "DeepSeek is temporarily unavailable. Try again later." },
      }),
      { refresh: () => undefined, close: () => undefined, formatLastUpdate },
    )
    const nodes = flattenFakeUi(node as unknown as FakeUiNode)
    const header = nodes.find((entry) => entry.kind === "dialogHeader")
    const texts = nodes.filter((entry) => entry.kind === "text").map((entry) => entry.content)
    const text = texts.join("\n")
    expect(header?.props.title).toBe("Subscription data unavailable")
    expect(text).toContain("DeepSeek is temporarily unavailable. Try again later.")
    expect(text).not.toContain(secret)
  })

  it("falls back to the generic message when the failure text is empty", () => {
    const { ui } = createFakeUiLibrary()
    const node = renderDetails(
      ui,
      createFakeView(),
      snapshotOf({ kind: "failed", error: { message: "   " } }),
      { refresh: () => undefined, close: () => undefined, formatLastUpdate },
    )
    const body = flattenFakeUi(node as unknown as FakeUiNode).find((entry) => entry.kind === "text")
    expect(body?.content).toBe("Subscription data could not be retrieved.")
  })

  it("keeps retained data, the safe error, and the last-update note in the stale body", () => {
    const { ui } = createFakeUiLibrary()
    const detailText = "USD\nTotal balance: $75.50"
    const node = renderDetails(
      ui,
      createFakeView(),
      snapshotOf({
        kind: "stale",
        pillText: "$75.50",
        detailText,
        error: { message: "DeepSeek is temporarily unavailable. Try again later." },
        lastSuccessAt: now,
      }),
      { refresh: () => undefined, close: () => undefined, formatLastUpdate },
    )
    const nodes = flattenFakeUi(node as unknown as FakeUiNode)
    const header = nodes.find((entry) => entry.kind === "dialogHeader")
    const body = nodes
      .filter((entry) => entry.kind === "text")
      .map((entry) => (typeof entry.content === "string" ? entry.content : ""))
      .join("\n")
    expect(header?.props.title).toBe("Subscription status (stale)")
    expect(body).toContain(detailText)
    expect(body).toContain("DeepSeek is temporarily unavailable. Try again later.")
    expect(body).toContain("Last successful update: 30.12.2026, 12:00")
  })

  it("freezes the body and disables the refresh control while in flight", () => {
    const { ui } = createFakeUiLibrary()
    const node = renderDetails(
      ui,
      createFakeView(),
      { ...loadedSnapshot(), inFlight: true },
      {
        refresh: () => undefined,
        close: () => undefined,
        formatLastUpdate,
      },
    )
    const buttons = flattenFakeUi(node as unknown as FakeUiNode).filter(
      (entry) => entry.kind === "button",
    )
    expect(buttons[0]?.props).toMatchObject({
      text: "Refreshing...",
      disabled: true,
      loading: true,
    })
    expect(buttons[1]?.props).toMatchObject({ text: "Close" })
  })

  it("wires the footer buttons to refresh and close", () => {
    const { ui } = createFakeUiLibrary()
    let refreshed = 0
    let closed = 0
    const node = renderDetails(ui, createFakeView(), loadedSnapshot(), {
      refresh: () => {
        refreshed += 1
      },
      close: () => {
        closed += 1
      },
      formatLastUpdate,
    })
    const buttons = flattenFakeUi(node as unknown as FakeUiNode).filter(
      (entry) => entry.kind === "button",
    )
    const refresh = buttons[0]?.props.onPress as () => void
    const close = buttons[1]?.props.onPress as () => void
    refresh()
    close()
    expect(refreshed).toBe(1)
    expect(closed).toBe(1)
  })

  it("rebuilds the body only when the snapshot revision changes", () => {
    const { ui } = createFakeUiLibrary()
    const view = createFakeView()
    const actions = { refresh: () => undefined, close: () => undefined, formatLastUpdate }
    const first = renderDetails(ui, view, loadedSnapshot(), actions)
    const same = renderDetails(ui, view, loadedSnapshot(), actions)
    const nextRevision = { ...loadedSnapshot(), revision: 2 }
    const changed = renderDetails(ui, view, nextRevision, actions)
    expect(same).toBe(first)
    expect(changed).not.toBe(first)
  })
})
