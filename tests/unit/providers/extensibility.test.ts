import { describe, expect, it } from "vitest"
import type { ProviderAdapter } from "../../../src/core/index.ts"
import { createProductionAdapters } from "../../../src/providers/index.ts"
import { createServerPlugin } from "../../../src/server/plugin.ts"
import {
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
  wireEntry,
} from "../../helpers/deepseek.ts"

interface Handlers {
  readonly listProviders: (input: unknown, context: unknown) => Promise<unknown>
  readonly fetchStatus: (input: unknown, context: unknown) => Promise<unknown>
}

function adapter(providerID: string, pillText: string): ProviderAdapter {
  return {
    providerID,
    async fetchStatus() {
      return { pillText, detailText: `${pillText} detail` }
    },
  }
}

function callContext() {
  return {
    signal: new AbortController().signal,
    error: () => {
      throw new Error("unexpected")
    },
  }
}

describe("adapter extensibility", () => {
  it("serves a second adapter with only its module and one registration entry", async () => {
    const registered: Handlers[] = []
    const context = {
      options: {},
      rpc: {
        async register(_definition: unknown, handlers: Handlers) {
          registered.push(handlers)
          return { dispose: async () => undefined, events: { emit: async () => undefined } }
        },
      },
    }

    const plugin = createServerPlugin({
      id: "test-plugin",
      adapters: [adapter("provider-a", "A"), adapter("provider-b", "B")],
    })
    await plugin.setup(context as never)

    const handlers = registered[0]
    if (handlers === undefined) throw new Error("handlers missing")

    await expect(handlers.listProviders({}, callContext())).resolves.toEqual({
      providerIDs: ["provider-a", "provider-b"],
    })
    await expect(
      handlers.fetchStatus({ providerID: "provider-b" }, callContext()),
    ).resolves.toEqual({
      status: "loaded",
      pillText: "B",
      detailText: "B detail",
    })
  })

  it("builds the production catalog from injected dependencies", async () => {
    const adapters = createProductionAdapters({
      deepseek: {
        credentials: createFakeCredentialSource(),
        fetch: createRecordingTransport(async () =>
          jsonResponse(balanceResponse([wireEntry()], true)),
        ).fetch,
      },
    })

    expect(adapters.map((current) => current.providerID)).toEqual(["deepseek"])
    const payload = await adapters[0]?.fetchStatus({ signal: new AbortController().signal })
    expect(payload?.pillText).toBe("$110.00")
  })
})
