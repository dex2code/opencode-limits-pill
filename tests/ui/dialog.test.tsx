import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library"
import { describe, expect, it, vi } from "vitest"
import type { SubscriptionState } from "../../src/core/index.ts"
import { DetailsDialog, type DetailsDialogProps } from "../../src/gui/dialog.tsx"
import { fakeUi, translate } from "../helpers/ui.tsx"

function renderDialog(
  state: SubscriptionState,
  overrides: Partial<Omit<DetailsDialogProps, "state">> = {},
) {
  const onClose = vi.fn()
  const onClosed = vi.fn()
  const result = render(() => (
    <DetailsDialog
      state={() => state}
      t={translate}
      ui={fakeUi}
      onClose={onClose}
      onClosed={onClosed}
      formatTime={() => "30.12.2026, 12:00"}
      {...overrides}
    />
  ))
  return { ...result, onClose, onClosed }
}

describe("DetailsDialog", () => {
  it("renders loaded detail text with an autofocused close control", () => {
    const { onClose } = renderDialog({
      kind: "loaded",
      pillText: "42% left",
      detailText: "Hourly limit: 42% remaining\nResets in 35 minutes",
      lastSuccessAt: 1,
    })

    expect(screen.getByTestId("dialog")).toHaveAttribute("data-title", "Subscription status")
    expect(screen.getByText(/Hourly limit/)).toBeInTheDocument()
    const close = screen.getByRole("button", { name: "Close" })
    expect(close).toHaveAttribute("data-autofocus", "true")

    fireEvent.click(close)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("renders the failure message", () => {
    renderDialog({ kind: "failed", error: { message: "Provider timeout" } })

    expect(screen.getByTestId("dialog")).toHaveAttribute(
      "data-title",
      "Subscription data unavailable",
    )
    expect(screen.getByText("Provider timeout")).toBeInTheDocument()
  })

  it("uses the fixed fallback for a missing or whitespace-only error message", () => {
    renderDialog({ kind: "failed", error: { message: "   " } })

    expect(screen.getByText("Subscription data could not be retrieved.")).toBeInTheDocument()
  })

  it("renders stale detail text, the error reason, and the last successful time", () => {
    renderDialog({
      kind: "stale",
      pillText: "42% left",
      detailText: "Hourly limit",
      error: { message: "periodic failure" },
      lastSuccessAt: 1,
    })

    const body = screen.getByTestId("dialog").textContent ?? ""
    expect(body).toContain("Hourly limit")
    expect(body).toContain("periodic failure")
    expect(body).toContain("Last successful update: 30.12.2026, 12:00")
  })

  it("preserves long text without changing the dialog structure", () => {
    const long = "x".repeat(2_000)
    const { container } = renderDialog({
      kind: "loaded",
      pillText: "42% left",
      detailText: long,
      lastSuccessAt: 1,
    })

    expect(screen.getByText(long)).toBeInTheDocument()
    const textBlock = container.querySelector('[style*="white-space"]')
    expect(textBlock).not.toBeNull()
    expect(textBlock?.getAttribute("style")).toContain("pre-wrap")
    expect(textBlock?.getAttribute("style")).toContain("overflow-wrap")
  })

  it("calls onClosed when the dialog is removed", () => {
    const { unmount, onClosed } = renderDialog({
      kind: "loaded",
      pillText: "42% left",
      detailText: "detail",
      lastSuccessAt: 1,
    })

    unmount()
    expect(onClosed).toHaveBeenCalledTimes(1)
  })
})

describe("DetailsDialog refresh control", () => {
  const loaded: SubscriptionState = {
    kind: "loaded",
    pillText: "42% left",
    detailText: "Hourly limit",
    lastSuccessAt: 1,
  }

  function footerButtons() {
    const dialog = screen.getByTestId("dialog")
    const buttons = [...dialog.querySelectorAll("footer button")]
    return buttons.map((button) => ({
      name: button.textContent ?? "",
      busy: button.getAttribute("data-busy"),
      disabled: button.getAttribute("data-disabled"),
    }))
  }

  it("renders Refresh before Close in every openable state when onRefresh is present", () => {
    const states: SubscriptionState[] = [
      loaded,
      { kind: "failed", error: { message: "Provider timeout" } },
      {
        kind: "stale",
        pillText: "42% left",
        detailText: "Hourly limit",
        error: { message: "periodic failure" },
        lastSuccessAt: 1,
      },
    ]

    for (const state of states) {
      renderDialog(state, { onRefresh: () => {} })
      expect(footerButtons().map((button) => button.name)).toEqual(["Refresh", "Close"])
      // The host removes rendered dialogs between iterations through cleanup.
      cleanup()
    }
  })

  it("keeps the footer unchanged when no onRefresh is provided", () => {
    renderDialog(loaded)

    expect(footerButtons().map((button) => button.name)).toEqual(["Close"])
  })

  it("shows the idle Refresh control and triggers exactly one refresh per activation", () => {
    const onRefresh = vi.fn()
    renderDialog(loaded, { onRefresh })

    const [refresh] = footerButtons()
    expect(refresh?.name).toBe("Refresh")
    expect(refresh?.busy).toBe("false")

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }))
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }))
    expect(onRefresh).toHaveBeenCalledTimes(2)
  })

  it("shows the busy indication, keeps the content frozen, and keeps Close focused while refreshing", () => {
    renderDialog(
      { kind: "failed", error: { message: "Provider timeout" } },
      {
        inFlight: () => true,
        onRefresh: () => {},
      },
    )

    const [refresh] = footerButtons()
    expect(refresh?.name).toBe("Refreshing...")
    expect(refresh?.busy).toBe("true")

    fireEvent.click(screen.getByRole("button", { name: "Refreshing..." }))
    expect(screen.queryByRole("button", { name: "Refreshing..." })).toBeInTheDocument()

    expect(screen.getByTestId("dialog")).toHaveAttribute(
      "data-title",
      "Subscription data unavailable",
    )
    expect(screen.getByText("Provider timeout")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Close" })).toHaveAttribute("data-autofocus", "true")
  })

  it("keeps Close enabled and working while the refresh control is busy", () => {
    const { onClose } = renderDialog(loaded, {
      inFlight: () => true,
      onRefresh: () => {},
    })

    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
