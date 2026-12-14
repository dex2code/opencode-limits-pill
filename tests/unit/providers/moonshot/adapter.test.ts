import { describe, expect, it } from "vitest"
import {
  createMoonshotBalanceAdapter,
  MOONSHOT_AI_GLOBAL,
} from "../../../../src/providers/moonshot/index.ts"
import {
  balanceResponse,
  createAbortError,
  createMoonshotTestDependencies,
  jsonResponse,
  moonshotPlatforms,
} from "../../../helpers/moonshot.ts"

describe("MoonshotBalanceAdapter", () => {
  it("shows the platform available balance with its currency symbol in the pill", async () => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform)
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)

      const payload = await adapter.fetchStatus({ signal: new AbortController().signal })

      expect(payload.pillText).toBe(`${platform.currencySymbol}49.58894`)
    }
  })

  it("shows Insufficient balance as a loaded payload when the available balance is 0", async () => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform, {
        handler: async () => jsonResponse(balanceResponse({ available_balance: 0 })),
      })
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)

      const payload = await adapter.fetchStatus({ signal: new AbortController().signal })

      expect(payload.pillText).toBe("Insufficient balance")
      expect(payload.detailText.trim().length).toBeGreaterThan(0)
    }
  })

  it("wires the exact per-platform breakdown into the details payload", async () => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform)
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)

      const payload = await adapter.fetchStatus({ signal: new AbortController().signal })

      expect(payload.detailText).toBe(
        [
          platform.currencyCode,
          `Available balance: ${platform.currencySymbol}49.58894`,
          `Voucher balance: ${platform.currencySymbol}46.58893`,
          `Cash balance: ${platform.currencySymbol}3.00001`,
          "",
          "Sufficient for API calls: Yes",
        ].join("\n"),
      )
    }
  })

  it("reads the active credential on every retrieval without caching", async () => {
    const dependencies = createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL, {
      apiKey: "first-key",
    })
    const adapter = createMoonshotBalanceAdapter(MOONSHOT_AI_GLOBAL, dependencies)
    const signal = new AbortController().signal

    await adapter.fetchStatus({ signal })
    dependencies.credentials.apiKey = "second-key"
    await adapter.fetchStatus({ signal })

    expect(dependencies.credentials.calls).toHaveLength(2)
    expect(dependencies.transport.calls).toHaveLength(2)
    expect(dependencies.transport.calls[0]?.headers.Authorization).toBe("Bearer first-key")
    expect(dependencies.transport.calls[1]?.headers.Authorization).toBe("Bearer second-key")
  })

  it("each instance calls only its own platform's URL", async () => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform)
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)

      await adapter.fetchStatus({ signal: new AbortController().signal })

      expect(dependencies.transport.calls).toHaveLength(1)
      expect(dependencies.transport.calls[0]?.url).toBe(platform.balanceUrl)
    }
  })

  it("rejects an already-aborted caller before resolving a credential", async () => {
    const dependencies = createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL)
    const adapter = createMoonshotBalanceAdapter(MOONSHOT_AI_GLOBAL, dependencies)
    const controller = new AbortController()
    controller.abort()

    await expect(adapter.fetchStatus({ signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    })
    expect(dependencies.credentials.calls).toHaveLength(0)
    expect(dependencies.transport.calls).toHaveLength(0)
  })

  it("rejects caller abort during retrieval as AbortError", async () => {
    const dependencies = createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL, {
      handler: async (request) =>
        new Promise((_resolve, reject) => {
          request.signal.addEventListener("abort", () => reject(createAbortError()), {
            once: true,
          })
        }),
    })
    const adapter = createMoonshotBalanceAdapter(MOONSHOT_AI_GLOBAL, dependencies)
    const controller = new AbortController()
    const request = adapter.fetchStatus({ signal: controller.signal })
    await Promise.resolve()
    await Promise.resolve()
    controller.abort()

    await expect(request).rejects.toMatchObject({ name: "AbortError" })
    expect(dependencies.transport.calls[0]?.signal.aborted).toBe(true)
  })

  it("is deterministic for identical inputs and doubles", async () => {
    const make = () => {
      const dependencies = createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL)
      return createMoonshotBalanceAdapter(MOONSHOT_AI_GLOBAL, dependencies)
    }
    const signal = new AbortController().signal

    await expect(make().fetchStatus({ signal })).resolves.toEqual(
      await make().fetchStatus({ signal }),
    )
  })

  it("exposes the platform provider ID", () => {
    for (const platform of moonshotPlatforms) {
      const dependencies = createMoonshotTestDependencies(platform)
      const adapter = createMoonshotBalanceAdapter(platform, dependencies)
      expect(adapter.providerID).toBe(platform.providerID)
    }
  })
})
