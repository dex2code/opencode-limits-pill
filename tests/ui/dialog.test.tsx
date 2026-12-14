import { fireEvent, render, screen } from "@solidjs/testing-library"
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
