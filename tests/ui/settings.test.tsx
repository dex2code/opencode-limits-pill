import { fireEvent, render, screen } from "@solidjs/testing-library"
import { createSignal } from "solid-js"
import { describe, expect, it } from "vitest"
import { SettingsView } from "../../src/gui/settings.tsx"
import { fakeUi, translate } from "../helpers/ui.tsx"

function Harness() {
  const [value, setValue] = createSignal(180)
  return (
    <>
      <SettingsView value={value} onCommit={setValue} t={translate} ui={fakeUi} />
      <output data-testid="stored">{value()}</output>
    </>
  )
}

function setup() {
  render(() => <Harness />)
  const input = screen.getByLabelText("Refresh interval in seconds") as HTMLInputElement
  return { input, stored: () => screen.getByTestId("stored").textContent }
}

describe("SettingsView", () => {
  it("shows the 180-second default and commits a valid value", () => {
    const { input, stored } = setup()
    expect(input.value).toBe("180")

    fireEvent.input(input, { target: { value: "60" } })
    fireEvent.keyDown(input, { key: "Enter" })

    expect(stored()).toBe("60")
    expect(input).toHaveAttribute("aria-invalid", "false")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it.each(["29", "0", "3601", "1.5", ""])("rejects %s and keeps the previous value", (invalid) => {
    const { input, stored } = setup()

    fireEvent.input(input, { target: { value: invalid } })
    fireEvent.keyDown(input, { key: "Enter" })

    expect(stored()).toBe("180")
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a whole number from 30 to 3600.")
  })

  it("validates on blur and commits a valid value", () => {
    const { input, stored } = setup()

    fireEvent.input(input, { target: { value: "29" } })
    fireEvent.focusOut(input)
    expect(stored()).toBe("180")
    expect(screen.getByRole("alert")).toBeInTheDocument()

    fireEvent.input(input, { target: { value: "60" } })
    fireEvent.focusOut(input)
    expect(stored()).toBe("60")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("describes the accepted range", () => {
    setup()
    expect(screen.getByText("Seconds between status refreshes (30–3600).")).toBeInTheDocument()
  })
})
