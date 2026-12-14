import { render, screen } from "@solidjs/testing-library"
import { type Accessor, createComponent, createSignal } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import {
  type ErrorDetail,
  type SubscriptionState,
  toErrorDetail,
} from "../../../../src/core/index.ts"
import { DetailsDialog } from "../../../../src/gui/dialog.tsx"
import { createZaiCodingPlanAdapter } from "../../../../src/providers/zai-coding-plan/index.ts"
import { fakeUi, translate } from "../../../helpers/ui.tsx"
import {
  createFakeClock,
  createFakeCredentialSource,
  createRecordingTransport,
  fiveHourEntry,
  jsonResponse,
  liveQuotaResponse,
  TEST_NOW_MS as now,
  quotaEnvelope,
} from "../../../helpers/zai-coding-plan.ts"

async function payloadFor(response: unknown) {
  const adapter = createZaiCodingPlanAdapter({
    credentials: createFakeCredentialSource(),
    clock: createFakeClock(now),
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

describe("Z.AI Coding Plan details modal", () => {
  it("shows the subscription-name title and the exact loaded breakdown", async () => {
    const payload = await payloadFor(liveQuotaResponse())
    const { textBlock } = renderDetails(() => ({
      kind: "loaded",
      ...payload,
      lastSuccessAt: now,
    }))

    expect(screen.getByTestId("dialog")).toHaveAttribute("data-title", "GLM Coding Plan Lite")
    expect(textBlock()?.textContent).toBe(
      [
        "5-hour window",
        "Used: 98 / 2,000 credits (4%)",
        "Resets in 2h 15m (2026-12-14 19:34 UTC)",
        "",
        "Weekly window",
        "Used: 1,757 / 10,000 credits (17%)",
        "Resets in 2d 5h 18m (2026-12-16 22:37 UTC)",
      ].join("\n"),
    )
  })

  it("shows only the 5-hour block and keeps the state loaded without a weekly entry", async () => {
    const payload = await payloadFor(quotaEnvelope({ limits: [fiveHourEntry()] }))
    const { textBlock } = renderDetails(() => ({
      kind: "loaded",
      ...payload,
      lastSuccessAt: now,
    }))

    expect(payload.pillText).toBe("5h usage: 4%")
    expect(textBlock()?.textContent).toBe(
      [
        "5-hour window",
        "Used: 98 / 2,000 credits (4%)",
        "Resets in 2h 15m (2026-12-14 19:34 UTC)",
      ].join("\n"),
    )
  })

  it("falls back to the existing generic titles when the payload has no detail title", () => {
    renderDetails(() => ({
      kind: "loaded",
      pillText: "42% left",
      detailText: "detail",
      lastSuccessAt: now,
    }))
    expect(screen.getByTestId("dialog")).toHaveAttribute("data-title", "Subscription status")
  })

  it("keeps the subscription title, breakdown, safe error, and update note in the stale modal", async () => {
    const payload = await payloadFor(liveQuotaResponse())
    const { textBlock } = renderDetails(() => ({
      kind: "stale",
      ...payload,
      error: { message: "Z.AI is temporarily unavailable. Try again later." },
      lastSuccessAt: now,
    }))

    expect(screen.getByTestId("dialog")).toHaveAttribute("data-title", "GLM Coding Plan Lite")
    const body = textBlock()?.textContent ?? ""
    expect(body).toContain(payload.detailText)
    expect(body).toContain("Z.AI is temporarily unavailable. Try again later.")
    expect(body).toContain("Last successful update: 30.12.2026, 12:00")
  })

  it("updates an open loaded modal in place when the breakdown changes", async () => {
    const first = await payloadFor(liveQuotaResponse())
    const second = await payloadFor(
      quotaEnvelope({ limits: [fiveHourEntry({ percentage: 9, currentValue: 180 })] }),
    )
    const [state, setState] = createSignal<SubscriptionState>({
      kind: "loaded",
      ...first,
      lastSuccessAt: now,
    })
    const { textBlock } = renderDetails(state)

    expect(textBlock()?.textContent).toContain("Used: 98 / 2,000 credits (4%)")
    setState({ kind: "loaded", ...second, lastSuccessAt: now + 1 })
    expect(textBlock()?.textContent).toContain("Used: 180 / 2,000 credits (9%)")
    expect(textBlock()?.textContent).not.toContain("Used: 98 / 2,000 credits (4%)")
  })

  it("shows the applicable safe error in the failed modal without raw output", async () => {
    const secret = "zai-modal-secret"
    const rawBody = "RAW_RESPONSE_MARKER"
    const adapter = createZaiCodingPlanAdapter({
      credentials: createFakeCredentialSource(secret),
      clock: createFakeClock(now),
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
    expect(textBlock()?.textContent).toBe("Z.AI is temporarily unavailable. Try again later.")
    expect(container.textContent).not.toContain(secret)
    expect(container.textContent).not.toContain(rawBody)
  })

  it("never renders adapter-provided secrets or the provider msg in the loaded modal", async () => {
    const secret = "zai-loaded-secret"
    const adapter = createZaiCodingPlanAdapter({
      credentials: createFakeCredentialSource(secret),
      clock: createFakeClock(now),
      fetch: createRecordingTransport(async () => jsonResponse(liveQuotaResponse())).fetch,
    })
    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    const { container } = renderDetails(() => ({
      kind: "loaded",
      ...payload,
      lastSuccessAt: now,
    }))

    expect(container.textContent).not.toContain(secret)
    expect(container.textContent).not.toContain("身份验证失败")
  })
})
