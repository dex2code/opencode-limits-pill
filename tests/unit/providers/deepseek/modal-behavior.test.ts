import { render, screen } from "@solidjs/testing-library"
import { type Accessor, createComponent, createSignal } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import {
  type ErrorDetail,
  type SubscriptionState,
  toErrorDetail,
} from "../../../../src/core/index.ts"
import { DetailsDialog } from "../../../../src/gui/dialog.tsx"
import { createDeepSeekAdapter } from "../../../../src/providers/deepseek/index.ts"
import {
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
  wireEntry,
} from "../../../helpers/deepseek.ts"
import { fakeUi, translate } from "../../../helpers/ui.tsx"

const now = 1_799_000_000_000

async function adapterPayload(response: unknown) {
  const adapter = createDeepSeekAdapter({
    credentials: createFakeCredentialSource(),
    fetch: createRecordingTransport(async () => jsonResponse(response)).fetch,
  })
  return adapter.fetchStatus({ signal: new AbortController().signal })
}

function renderDetails(state: Accessor<SubscriptionState>) {
  const result = render(() =>
    createComponent(DetailsDialog, {
      state,
      t: translate,
      ui: fakeUi,
      onClose: vi.fn(),
      onClosed: vi.fn(),
      formatTime: () => "30.12.2026, 12:00",
    }),
  )
  const textBlock = () => result.container.querySelector('[style*="white-space"]')
  return { ...result, textBlock }
}

describe("DeepSeek details modal", () => {
  it("shows the loaded breakdown with unchanged title, labels, and no invented plan concepts", async () => {
    const payload = await adapterPayload(balanceResponse([wireEntry()], true))
    const state: Accessor<SubscriptionState> = () => ({
      kind: "loaded",
      ...payload,
      lastSuccessAt: now,
    })
    const { textBlock } = renderDetails(state)

    expect(screen.getByTestId("dialog")).toHaveAttribute("data-title", "Subscription status")
    expect(textBlock()?.textContent).toBe(
      [
        "USD",
        "Total balance: $110.00",
        "Granted balance: $10.00",
        "Topped-up balance: $100.00",
        "",
        "Sufficient for API calls: Yes",
      ].join("\n"),
    )
    expect(textBlock()?.textContent).not.toMatch(/%|reset|renew|quota|top up/i)
  })

  it("shows reported values and No for an insufficient balance loaded state", async () => {
    const payload = await adapterPayload(balanceResponse([wireEntry()], false))
    expect(payload.pillText).toBe("Insufficient balance")
    const { textBlock } = renderDetails(() => ({
      kind: "loaded",
      ...payload,
      lastSuccessAt: now,
    }))

    expect(textBlock()?.textContent).toBe(
      [
        "USD",
        "Total balance: $110.00",
        "Granted balance: $10.00",
        "Topped-up balance: $100.00",
        "",
        "Sufficient for API calls: No",
      ].join("\n"),
    )
  })

  it("keeps the last breakdown, safe error, and last-update note in the stale modal", async () => {
    const payload = await adapterPayload(
      balanceResponse(
        [
          wireEntry({
            currency: "CNY",
            total_balance: "50.00",
            granted_balance: "0.00",
            topped_up_balance: "50.00",
          }),
          wireEntry(),
        ],
        true,
      ),
    )
    const { textBlock } = renderDetails(() => ({
      kind: "stale",
      ...payload,
      error: { message: "DeepSeek is temporarily unavailable. Try again later." },
      lastSuccessAt: now,
    }))

    expect(screen.getByTestId("dialog")).toHaveAttribute(
      "data-title",
      "Subscription status (stale)",
    )
    const body = textBlock()?.textContent ?? ""
    expect(body).toContain(payload.detailText)
    expect(body).toContain("DeepSeek is temporarily unavailable. Try again later.")
    expect(body).toContain("Last successful update: 30.12.2026, 12:00")
  })

  it("updates an open loaded modal in place when the breakdown changes", async () => {
    const first = await adapterPayload(balanceResponse([wireEntry()], true))
    const second = await adapterPayload(
      balanceResponse(
        [
          wireEntry({
            total_balance: "75.50",
            granted_balance: "0.00",
            topped_up_balance: "75.50",
          }),
        ],
        true,
      ),
    )
    const [state, setState] = createSignal<SubscriptionState>({
      kind: "loaded",
      ...first,
      lastSuccessAt: now,
    })
    const { textBlock } = renderDetails(state)

    expect(textBlock()?.textContent).toContain("Total balance: $110.00")
    setState({ kind: "loaded", ...second, lastSuccessAt: now + 1 })
    expect(textBlock()?.textContent).toContain("Total balance: $75.50")
    expect(textBlock()?.textContent).not.toContain("Total balance: $110.00")
  })

  it("shows the applicable safe error in the failed modal without raw output", async () => {
    const secret = "sk-modal-secret"
    const rawBody = "RAW_RESPONSE_MARKER"
    const adapter = createDeepSeekAdapter({
      credentials: createFakeCredentialSource(secret),
      fetch: createRecordingTransport(async () => {
        throw new Error(`${secret} ${rawBody}`)
      }).fetch,
    })
    let errorDetail: ErrorDetail | undefined
    try {
      await adapter.fetchStatus({ signal: new AbortController().signal })
      throw new Error("Expected failure")
    } catch (error) {
      errorDetail = toErrorDetail(error)
    }
    const { textBlock, container } = renderDetails(() => ({
      kind: "failed",
      error: errorDetail ?? { message: "" },
    }))

    expect(screen.getByTestId("dialog")).toHaveAttribute(
      "data-title",
      "Subscription data unavailable",
    )
    expect(textBlock()?.textContent).toBe("DeepSeek is temporarily unavailable. Try again later.")
    expect(container.textContent).not.toContain(secret)
    expect(container.textContent).not.toContain(rawBody)
  })
})
