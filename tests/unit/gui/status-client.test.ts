import { describe, expect, it } from "vitest"
import { GENERIC_FAILURE_MESSAGE } from "../../../src/core/index"
import type { StatusGateway } from "../../../src/gui/ports"
import { createRpcStatusClient } from "../../../src/gui/status-client"

function createScriptableGateway() {
  const scripted = new Map<string, (() => Promise<unknown>) | unknown>()
  const gateway: StatusGateway = {
    async call(method) {
      const scriptedResponse = scripted.get(method)
      if (scriptedResponse === undefined) throw new Error(`no response scripted for ${method}`)
      return typeof scriptedResponse === "function" ? scriptedResponse() : scriptedResponse
    },
  }
  return {
    gateway,
    setResponse(method: string, response: unknown): void {
      scripted.set(method, response)
    },
    setRejection(method: string, reason: unknown): void {
      scripted.set(method, async () => {
        throw reason
      })
    },
  }
}

describe("rpc status client", () => {
  it("decodes the provider catalog", async () => {
    const { gateway, setResponse } = createScriptableGateway()
    setResponse("listProviders", { providerIDs: ["deepseek", "moonshotai"] })
    const catalog = await createRpcStatusClient(gateway).listProviders()
    expect([...catalog].sort()).toEqual(["deepseek", "moonshotai"])
  })

  it("maps a malformed or failed catalog response to an empty catalog", async () => {
    const garbage = createScriptableGateway()
    garbage.setResponse("listProviders", { nope: true })
    expect([...(await createRpcStatusClient(garbage.gateway).listProviders())]).toEqual([])

    const rejected = createScriptableGateway()
    rejected.setRejection("listProviders", new Error("transport down"))
    expect([...(await createRpcStatusClient(rejected.gateway).listProviders())]).toEqual([])
  })

  it("decodes loaded, failed, and unsupported status results", async () => {
    const { gateway, setResponse } = createScriptableGateway()
    setResponse("fetchStatus", {
      status: "loaded",
      pillText: "$110.00",
      detailText: "USD\nTotal balance: $110.00",
    })
    const client = createRpcStatusClient(gateway)
    await expect(client.fetchStatus({ providerID: "deepseek" })).resolves.toMatchObject({
      status: "loaded",
      pillText: "$110.00",
    })

    setResponse("fetchStatus", {
      status: "failed",
      error: {
        message: "DeepSeek rate limit reached. Try again later.",
        code: "deepseek.rate_limited",
      },
    })
    await expect(client.fetchStatus({ providerID: "deepseek" })).resolves.toEqual({
      status: "failed",
      error: {
        message: "DeepSeek rate limit reached. Try again later.",
        code: "deepseek.rate_limited",
      },
    })

    setResponse("fetchStatus", { status: "unsupported" })
    await expect(client.fetchStatus({ providerID: "other" })).resolves.toEqual({
      status: "unsupported",
    })
  })

  it("maps malformed and transport failures to the generic safe failure", async () => {
    const { gateway, setResponse, setRejection } = createScriptableGateway()
    const client = createRpcStatusClient(gateway)

    setResponse("fetchStatus", { status: "weird" })
    await expect(client.fetchStatus({ providerID: "deepseek" })).resolves.toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })

    setRejection("fetchStatus", new Error("transport down"))
    await expect(client.fetchStatus({ providerID: "deepseek" })).resolves.toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })
  })

  it("propagates cancellation instead of turning it into a failure", async () => {
    const { gateway, setRejection } = createScriptableGateway()
    setRejection("fetchStatus", Object.assign(new Error("Aborted"), { name: "AbortError" }))
    const controller = new AbortController()
    await expect(
      createRpcStatusClient(gateway).fetchStatus(
        { providerID: "deepseek" },
        { signal: controller.signal },
      ),
    ).rejects.toMatchObject({ name: "AbortError" })
  })
})
