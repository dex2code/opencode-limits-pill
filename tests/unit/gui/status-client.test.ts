import { describe, expect, it, vi } from "vitest"
import { GENERIC_FAILURE_MESSAGE } from "../../../src/core/index.ts"
import { createRpcStatusClient, type StatusRpcClient } from "../../../src/gui/status-client.ts"
import { abortError } from "../../helpers/fakes.ts"

function rpc(overrides: Partial<StatusRpcClient> = {}): StatusRpcClient {
  return {
    async listProviders() {
      return { providerIDs: ["provider-a"] }
    },
    async fetchStatus() {
      return { status: "loaded", pillText: "42% left", detailText: "detail" }
    },
    ...overrides,
  }
}

describe("createRpcStatusClient", () => {
  it("caches the provider catalog per RPC client", async () => {
    const listProviders = vi.fn(async () => ({ providerIDs: ["provider-a"] }))
    let current = rpc({ listProviders })
    const client = createRpcStatusClient(() => current)

    await expect(client.listProviders()).resolves.toEqual(new Set(["provider-a"]))
    await expect(client.listProviders()).resolves.toEqual(new Set(["provider-a"]))
    expect(listProviders).toHaveBeenCalledTimes(1)

    const nextList = vi.fn(async () => ({ providerIDs: ["provider-b"] }))
    current = rpc({ listProviders: nextList })
    await expect(client.listProviders()).resolves.toEqual(new Set(["provider-b"]))
    expect(nextList).toHaveBeenCalledTimes(1)
  })

  it("throws for malformed catalog output", async () => {
    const client = createRpcStatusClient(() =>
      rpc({
        async listProviders() {
          return { providerIDs: ["a", 1] }
        },
      }),
    )
    await expect(client.listProviders()).rejects.toThrow("Malformed listProviders output.")
  })

  it("decodes loaded status and passes the abort signal", async () => {
    const signal = new AbortController().signal
    const fetchStatus = vi.fn(async () => ({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    }))
    const client = createRpcStatusClient(() => rpc({ fetchStatus }))

    await expect(client.fetchStatus({ providerID: "provider-a" }, { signal })).resolves.toEqual({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    })
    expect(fetchStatus).toHaveBeenCalledWith({ providerID: "provider-a" }, { signal })
  })

  it("maps malformed status output to the fixed generic failure", async () => {
    const client = createRpcStatusClient(() =>
      rpc({
        async fetchStatus() {
          return { status: "loaded", pillText: "" }
        },
      }),
    )
    await expect(client.fetchStatus({ providerID: "provider-a" })).resolves.toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })
  })

  it("maps transport failures to the fixed generic failure", async () => {
    const client = createRpcStatusClient(() =>
      rpc({
        async fetchStatus() {
          throw new Error("offline")
        },
      }),
    )
    await expect(client.fetchStatus({ providerID: "provider-a" })).resolves.toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })
  })

  it("rethrows cancellation", async () => {
    const client = createRpcStatusClient(() =>
      rpc({
        async fetchStatus() {
          throw abortError()
        },
      }),
    )
    await expect(client.fetchStatus({ providerID: "provider-a" })).rejects.toMatchObject({
      name: "AbortError",
    })
  })

  it("passes unsupported through", async () => {
    const client = createRpcStatusClient(() =>
      rpc({
        async fetchStatus() {
          return { status: "unsupported" }
        },
      }),
    )
    await expect(client.fetchStatus({ providerID: "missing" })).resolves.toEqual({
      status: "unsupported",
    })
  })
})
