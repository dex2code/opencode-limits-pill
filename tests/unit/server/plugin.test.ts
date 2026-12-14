import { describe, expect, it } from "vitest"
import type { ProviderAdapter } from "../../../src/core/index.ts"
import { StatusRpc } from "../../../src/rpc.ts"
import { createServerPlugin } from "../../../src/server/plugin.ts"

interface RegisteredHandlers {
  readonly listProviders: (input: unknown, context: unknown) => Promise<unknown>
  readonly fetchStatus: (input: unknown, context: unknown) => Promise<unknown>
}

function adapter(providerID: string, pillText = "42% left"): ProviderAdapter {
  return {
    providerID,
    async fetchStatus() {
      return { pillText, detailText: `${pillText} detail` }
    },
  }
}

function createContext(options: Record<string, unknown> = {}) {
  const registered: { definition: unknown; handlers: RegisteredHandlers }[] = []
  let disposed = false
  const dispatches: string[] = []

  const context = {
    options,
    rpc: {
      async register(definition: unknown, handlers: RegisteredHandlers) {
        dispatches.push("register")
        registered.push({ definition, handlers })
        return {
          async dispose() {
            disposed = true
          },
          events: { emit: async () => undefined },
        }
      },
    },
  }

  return {
    context,
    registered,
    get disposed() {
      return disposed
    },
    dispatches,
  }
}

const callContext = () => ({
  signal: new AbortController().signal,
  error: () => {
    throw new Error("unexpected handler error")
  },
})

function collectKeys(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return []
  if (Array.isArray(value)) return value.flatMap(collectKeys)
  return Object.entries(value).flatMap(([key, nested]) => [key, ...collectKeys(nested)])
}

describe("createServerPlugin", () => {
  it("registers the typed status RPC and serves discovery and status", async () => {
    const fake = createContext()
    const plugin = createServerPlugin({
      id: "test-plugin",
      adapters: [adapter("provider-a"), adapter("provider-b")],
    })

    expect(plugin.id).toBe("test-plugin")
    const cleanup = await plugin.setup(fake.context as never)

    expect(fake.dispatches).toEqual(["register"])
    expect(fake.registered[0]?.definition).toBe(StatusRpc)

    const handlers = fake.registered[0]?.handlers
    expect(handlers).toBeDefined()
    if (handlers === undefined) throw new Error("handlers missing")

    await expect(handlers.listProviders({}, callContext())).resolves.toEqual({
      providerIDs: ["provider-a", "provider-b"],
    })
    await expect(
      handlers.fetchStatus({ providerID: "provider-a" }, callContext()),
    ).resolves.toEqual({
      status: "loaded",
      pillText: "42% left",
      detailText: "42% left detail",
    })
    await expect(handlers.fetchStatus({ providerID: "missing" }, callContext())).resolves.toEqual({
      status: "unsupported",
    })

    if (typeof cleanup === "function") await cleanup()
    expect(fake.disposed).toBe(true)
  })

  it("builds adapters from plugin options when the source is a factory", async () => {
    const fake = createContext({ providerID: "from-options" })
    const plugin = createServerPlugin({
      id: "test-plugin",
      adapters: (options) => [adapter(String(options.providerID))],
    })

    await plugin.setup(fake.context as never)
    const handlers = fake.registered[0]?.handlers
    if (handlers === undefined) throw new Error("handlers missing")

    await expect(handlers.listProviders({}, callContext())).resolves.toEqual({
      providerIDs: ["from-options"],
    })
  })

  it("passes the plugin setup context to an adapter factory", async () => {
    const fake = createContext({ providerID: "from-options" })
    const seen: unknown[] = []
    const plugin = createServerPlugin({
      id: "test-plugin",
      adapters: (options, context) => {
        seen.push(context)
        return [adapter(String(options.providerID))]
      },
    })

    await plugin.setup(fake.context as never)

    expect(seen).toEqual([fake.context])
  })

  it("rejects an invalid fetchStatus input instead of calling an adapter", async () => {
    const fake = createContext()
    const plugin = createServerPlugin({ id: "test-plugin", adapters: [adapter("provider-a")] })
    await plugin.setup(fake.context as never)
    const handlers = fake.registered[0]?.handlers
    if (handlers === undefined) throw new Error("handlers missing")

    await expect(handlers.fetchStatus({}, callContext())).rejects.toThrow(
      "must include a providerID",
    )
  })

  it("keeps patterns out of the RPC schemas because the host disables them", () => {
    const methods = StatusRpc.methods as Record<
      string,
      { readonly input: unknown; readonly output: unknown }
    >
    for (const method of Object.values(methods)) {
      expect(collectKeys(method.input)).not.toContain("pattern")
      expect(collectKeys(method.output)).not.toContain("pattern")
    }
  })

  it("exposes the production server entry with the package id and all four built-in adapters", async () => {
    const fake = createContext()
    const { default: server } = await import("../../../src/server/index.ts")
    expect(server.id).toBe("opencode-limits-pill")

    await server.setup(fake.context as never)
    const handlers = fake.registered[0]?.handlers
    if (handlers === undefined) throw new Error("handlers missing")

    await expect(handlers.listProviders({}, callContext())).resolves.toEqual({
      providerIDs: ["deepseek", "zai-coding-plan", "moonshotai", "moonshotai-cn"],
    })
  })

  it("wires each Moonshot platform's credential resolver and fetch without a clock", async () => {
    const fake = createContext()
    const requestedProviderIDs: string[] = []
    const context = fake.context as typeof fake.context & {
      provider?: {
        get(input: { providerID: string }): Promise<{ data: { integrationID: string | undefined } }>
      }
    }
    context.provider = {
      async get(input: { providerID: string }) {
        requestedProviderIDs.push(input.providerID)
        return { data: { integrationID: undefined } }
      },
    }
    const fetchCalls: unknown[] = []
    const originalFetch = globalThis.fetch
    globalThis.fetch = ((...args: unknown[]) => {
      fetchCalls.push(args)
      throw new Error("the production fetch must not be reached without a credential")
    }) as typeof globalThis.fetch
    try {
      const { default: server } = await import("../../../src/server/index.ts")
      await server.setup(context as never)
      const handlers = fake.registered[0]?.handlers
      if (handlers === undefined) throw new Error("handlers missing")

      await expect(
        handlers.fetchStatus({ providerID: "moonshotai" }, callContext()),
      ).resolves.toMatchObject({
        status: "failed",
        error: {
          message:
            "Moonshot AI API key is not configured. Connect the Moonshot AI provider in OpenCode.",
          code: "moonshotai.credential_missing",
        },
      })
      await expect(
        handlers.fetchStatus({ providerID: "moonshotai-cn" }, callContext()),
      ).resolves.toMatchObject({
        status: "failed",
        error: {
          message:
            "Moonshot AI (China) API key is not configured. Connect the Moonshot AI (China) provider in OpenCode.",
          code: "moonshotai-cn.credential_missing",
        },
      })
      expect(requestedProviderIDs).toEqual(["moonshotai", "moonshotai-cn"])
      expect(fetchCalls).toHaveLength(0)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it("passes an adapter-supplied detail title through the status RPC", async () => {
    const fake = createContext()
    const titled: ProviderAdapter = {
      providerID: "provider-a",
      async fetchStatus() {
        return { pillText: "42% left", detailText: "detail", detailTitle: "GLM Coding Plan Lite" }
      },
    }
    const plugin = createServerPlugin({ id: "test-plugin", adapters: [titled] })
    await plugin.setup(fake.context as never)
    const handlers = fake.registered[0]?.handlers
    if (handlers === undefined) throw new Error("handlers missing")

    await expect(
      handlers.fetchStatus({ providerID: "provider-a" }, callContext()),
    ).resolves.toEqual({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
      detailTitle: "GLM Coding Plan Lite",
    })
  })

  it("declares the optional detail title in the fetchStatus output schema", () => {
    const output = StatusRpc.methods.fetchStatus.output as {
      properties: Record<string, unknown>
      required: readonly string[]
    }
    expect(output.properties.detailTitle).toEqual({ type: "string", minLength: 1 })
    expect(output.required).toEqual(["status"])
  })
})
