import { describe, expect, it } from "vitest"
import { createDeepSeekAdapter } from "../../../../src/providers/deepseek/index.ts"
import {
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
  wireEntry,
} from "../../../helpers/deepseek.ts"

describe("DeepSeekBalanceAdapter", () => {
  it("shows the formatted USD total in the pill", async () => {
    const credentials = createFakeCredentialSource()
    const transport = createRecordingTransport(async () =>
      jsonResponse(balanceResponse([wireEntry()], true)),
    )
    const adapter = createDeepSeekAdapter({ credentials, fetch: transport.fetch })

    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })

    expect(payload.pillText).toBe("$110.00")
    expect(payload.detailText.trim().length).toBeGreaterThan(0)
  })

  it("formats CNY and multiple currencies in response order", async () => {
    const credentials = createFakeCredentialSource()
    const cny = wireEntry({
      currency: "CNY",
      total_balance: "50.00",
      granted_balance: "0.00",
      topped_up_balance: "50.00",
    })
    const usd = wireEntry()
    const adapter = createDeepSeekAdapter({
      credentials,
      fetch: createRecordingTransport(async () => jsonResponse(balanceResponse([cny, usd], true)))
        .fetch,
    })

    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(payload.pillText).toBe("¥50.00 · $110.00")
  })

  it("formats an unknown valid currency with its code prefix", async () => {
    const adapter = createDeepSeekAdapter({
      credentials: createFakeCredentialSource(),
      fetch: createRecordingTransport(async () =>
        jsonResponse(
          balanceResponse(
            [
              wireEntry({
                currency: "EUR",
                total_balance: "12.00",
                granted_balance: "2.00",
                topped_up_balance: "10.00",
              }),
            ],
            true,
          ),
        ),
      ).fetch,
    })

    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(payload.pillText).toBe("EUR 12.00")
  })

  it("shows Insufficient balance in the loaded payload when DeepSeek reports it", async () => {
    const adapter = createDeepSeekAdapter({
      credentials: createFakeCredentialSource(),
      fetch: createRecordingTransport(async () =>
        jsonResponse(balanceResponse([wireEntry()], false)),
      ).fetch,
    })

    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    expect(payload.pillText).toBe("Insufficient balance")
    expect(payload.detailText.trim().length).toBeGreaterThan(0)
  })

  it("reads the active credential on every retrieval without caching", async () => {
    const credentials = createFakeCredentialSource("first-key")
    const transport = createRecordingTransport(async () =>
      jsonResponse(balanceResponse([wireEntry()], true)),
    )
    const adapter = createDeepSeekAdapter({ credentials, fetch: transport.fetch })
    const signal = new AbortController().signal

    await adapter.fetchStatus({ signal })
    credentials.apiKey = "second-key"
    await adapter.fetchStatus({ signal })

    expect(credentials.calls).toHaveLength(2)
    expect(transport.calls).toHaveLength(2)
    expect(transport.calls[0]?.headers.Authorization).toBe("Bearer first-key")
    expect(transport.calls[1]?.headers.Authorization).toBe("Bearer second-key")
  })

  it("rejects an already-aborted caller before resolving a credential", async () => {
    const credentials = createFakeCredentialSource()
    const adapter = createDeepSeekAdapter({
      credentials,
      fetch: createRecordingTransport(async () => jsonResponse(balanceResponse())).fetch,
    })
    const controller = new AbortController()
    controller.abort()

    await expect(adapter.fetchStatus({ signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    })
    expect(credentials.calls).toHaveLength(0)
  })

  it("is deterministic for identical inputs and doubles", async () => {
    const make = () =>
      createDeepSeekAdapter({
        credentials: createFakeCredentialSource(),
        fetch: createRecordingTransport(async () =>
          jsonResponse(balanceResponse([wireEntry()], true)),
        ).fetch,
      })
    const signal = new AbortController().signal

    await expect(make().fetchStatus({ signal })).resolves.toEqual(
      await make().fetchStatus({ signal }),
    )
  })

  it("never shows percentage, reset, renewal, or quota concepts", async () => {
    const adapter = createDeepSeekAdapter({
      credentials: createFakeCredentialSource(),
      fetch: createRecordingTransport(async () =>
        jsonResponse(balanceResponse([wireEntry()], true)),
      ).fetch,
    })

    const payload = await adapter.fetchStatus({ signal: new AbortController().signal })
    const displayed = `${payload.pillText}\n${payload.detailText}`
    expect(displayed).not.toMatch(/%|reset|renew|quota|period/i)
  })
})
