import { describe, expect, it } from "vitest"
import {
  type OpenCodeCredentialContext,
  resolveOpenCodeApiKey,
} from "../../../src/server/credentials.ts"
import { deferred } from "../../helpers/fakes.ts"

interface FakeCalls {
  readonly get: string[]
  readonly active: string[]
  readonly resolve: unknown[]
}

interface FakeOverrides {
  readonly get?: (input: { readonly providerID: string }) => Promise<unknown>
  readonly active?: (integrationID: string) => Promise<unknown>
  readonly resolve?: (connection: unknown) => Promise<unknown>
}

function createContext(overrides: FakeOverrides = {}): {
  readonly context: OpenCodeCredentialContext
  readonly calls: FakeCalls
} {
  const calls: FakeCalls = { get: [], active: [], resolve: [] }
  const context = {
    provider: {
      async get(input: { readonly providerID: string }) {
        calls.get.push(input.providerID)
        return overrides.get ? overrides.get(input) : { data: { integrationID: "deepseek" } }
      },
    },
    integration: {
      connection: {
        async active(integrationID: string) {
          calls.active.push(integrationID)
          return overrides.active
            ? overrides.active(integrationID)
            : { type: "credential", id: "cred-1", label: "DeepSeek", method: "key" }
        },
        async resolve(connection: unknown) {
          calls.resolve.push(connection)
          return overrides.resolve
            ? overrides.resolve(connection)
            : { type: "key", key: "resolved-key" }
        },
      },
    },
  } as unknown as OpenCodeCredentialContext
  return { context, calls }
}

const signal = () => new AbortController().signal

describe("resolveOpenCodeApiKey", () => {
  it("resolves the active stored key for the official provider", async () => {
    const connection = { type: "credential", id: "cred-1", label: "DeepSeek", method: "key" }
    const { context, calls } = createContext({
      active: async () => connection,
      resolve: async () => ({ type: "key", key: "stored-key" }),
    })

    await expect(resolveOpenCodeApiKey(context, "deepseek", signal())).resolves.toBe("stored-key")
    expect(calls.get).toEqual(["deepseek"])
    expect(calls.active).toEqual(["deepseek"])
    expect(calls.resolve).toEqual([connection])
  })

  it("uses a key resolved from an active environment-backed connection", async () => {
    const { context, calls } = createContext({
      active: async () => ({ type: "env", name: "DEEPSEEK_API_KEY" }),
      resolve: async () => ({ type: "key", key: "env-key" }),
    })

    await expect(resolveOpenCodeApiKey(context, "deepseek", signal())).resolves.toBe("env-key")
    expect(calls.active).toEqual(["deepseek"])
  })

  it("returns undefined when the provider has no integration or active connection", async () => {
    const noIntegration = createContext({ get: async () => ({ data: {} }) })
    await expect(
      resolveOpenCodeApiKey(noIntegration.context, "deepseek", signal()),
    ).resolves.toBeUndefined()
    expect(noIntegration.calls.active).toEqual([])

    const noConnection = createContext({ active: async () => undefined })
    await expect(
      resolveOpenCodeApiKey(noConnection.context, "deepseek", signal()),
    ).resolves.toBeUndefined()
    expect(noConnection.calls.resolve).toEqual([])
  })

  it("returns undefined when the active connection resolves to no usable key", async () => {
    for (const credential of [
      undefined,
      { type: "oauth", methodID: "oauth", refresh: "r", access: "a", expires: 1 },
      { type: "external", methodID: "external" },
      { type: "key", key: "" },
      { type: "key", key: "   " },
    ]) {
      const { context } = createContext({ resolve: async () => credential })
      await expect(resolveOpenCodeApiKey(context, "deepseek", signal())).resolves.toBeUndefined()
    }
  })

  it("returns undefined when a non-abort lookup fails", async () => {
    for (const overrides of [
      { get: async () => Promise.reject(new Error("get failed")) },
      { active: async () => Promise.reject(new Error("active failed")) },
      { resolve: async () => Promise.reject(new Error("resolve failed")) },
    ] satisfies FakeOverrides[]) {
      const { context } = createContext(overrides)
      await expect(resolveOpenCodeApiKey(context, "deepseek", signal())).resolves.toBeUndefined()
    }
  })

  it("resolves the credential again on every call so changes are observed", async () => {
    let key = "first-key"
    const { context, calls } = createContext({
      resolve: async () => ({ type: "key", key }),
    })

    await expect(resolveOpenCodeApiKey(context, "deepseek", signal())).resolves.toBe("first-key")
    key = "second-key"
    await expect(resolveOpenCodeApiKey(context, "deepseek", signal())).resolves.toBe("second-key")
    expect(calls.get).toHaveLength(2)
    expect(calls.active).toHaveLength(2)
    expect(calls.resolve).toHaveLength(2)

    key = ""
    await expect(resolveOpenCodeApiKey(context, "deepseek", signal())).resolves.toBeUndefined()
  })

  it("rejects an already-aborted request without looking up anything", async () => {
    const { context, calls } = createContext()
    const controller = new AbortController()
    controller.abort()

    await expect(
      resolveOpenCodeApiKey(context, "deepseek", controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(calls.get).toEqual([])
    expect(calls.active).toEqual([])
    expect(calls.resolve).toEqual([])
  })

  it("rejects with an abort error when cancellation happens during lookup", async () => {
    const pending = deferred<unknown>()
    const { context, calls } = createContext({ get: () => pending.promise })
    const controller = new AbortController()

    const request = resolveOpenCodeApiKey(context, "deepseek", controller.signal)
    controller.abort()
    pending.resolve({ data: { integrationID: "deepseek" } })

    await expect(request).rejects.toMatchObject({ name: "AbortError" })
    expect(calls.active).toEqual([])
  })
})
