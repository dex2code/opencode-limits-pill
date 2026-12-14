import { describe, expect, it } from "vitest"
import {
  DuplicateProviderAdapterError,
  type ProviderAdapter,
  ProviderRegistry,
} from "../../../src/core/index.ts"

function adapter(providerID: string, pillText = "42% left"): ProviderAdapter {
  return {
    providerID,
    async fetchStatus() {
      return { pillText, detailText: `${pillText} detail` }
    },
  }
}

describe("ProviderRegistry", () => {
  it("registers adapters and looks them up by exact provider ID", () => {
    const registry = new ProviderRegistry()
    const first = adapter("provider-a")
    registry.register(first)

    expect(registry.get("provider-a")).toBe(first)
    expect(registry.get("provider-b")).toBeUndefined()
    expect(registry.listProviderIDs()).toEqual(["provider-a"])
    expect([...registry.catalog()]).toEqual(["provider-a"])
    expect(registry.size).toBe(1)
  })

  it("rejects a duplicate and keeps the first adapter authoritative", () => {
    const registry = new ProviderRegistry()
    const first = adapter("provider-a", "first")
    const duplicate = adapter("provider-a", "second")
    registry.register(first)

    expect(() => registry.register(duplicate)).toThrow(DuplicateProviderAdapterError)
    expect(registry.get("provider-a")).toBe(first)
    expect(registry.listProviderIDs()).toEqual(["provider-a"])
  })

  it("rejects structurally invalid adapters", () => {
    const registry = new ProviderRegistry()

    expect(() =>
      registry.register({ providerID: "", fetchStatus: async () => ({}) } as never),
    ).toThrow(TypeError)
    expect(() => registry.register({ providerID: "provider-a" } as never)).toThrow(TypeError)
    expect(() => registry.register(null as never)).toThrow(TypeError)
  })
})
