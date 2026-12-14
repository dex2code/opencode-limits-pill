import { describe, expect, it, vi } from "vitest"
import {
  GENERIC_FAILURE_MESSAGE,
  type ProviderAdapter,
  ProviderAdapterError,
  ProviderRegistry,
} from "../../../src/core/index.ts"
import { StatusService } from "../../../src/server/status-service.ts"
import { abortError } from "../../helpers/fakes.ts"

function adapter(providerID: string, fetchStatus: ProviderAdapter["fetchStatus"]): ProviderAdapter {
  return { providerID, fetchStatus }
}

function serviceWith(...adapters: ProviderAdapter[]): StatusService {
  const registry = new ProviderRegistry()
  for (const current of adapters) registry.register(current)
  return new StatusService(registry)
}

describe("StatusService", () => {
  it("returns unsupported for a provider without an adapter", async () => {
    const service = serviceWith()
    await expect(
      service.fetchStatus("missing", { signal: new AbortController().signal }),
    ).resolves.toEqual({ status: "unsupported" })
  })

  it("returns loaded for valid adapter text", async () => {
    const service = serviceWith(
      adapter("provider-a", async () => ({ pillText: "42% left", detailText: "detail" })),
    )
    await expect(
      service.fetchStatus("provider-a", { signal: new AbortController().signal }),
    ).resolves.toEqual({
      status: "loaded",
      pillText: "42% left",
      detailText: "detail",
    })
  })

  it("includes a valid adapter-supplied detail title in the loaded result", async () => {
    const service = serviceWith(
      adapter("provider-a", async () => ({
        pillText: "5h usage: 4%",
        detailText: "detail",
        detailTitle: "GLM Coding Plan Lite",
      })),
    )
    await expect(
      service.fetchStatus("provider-a", { signal: new AbortController().signal }),
    ).resolves.toEqual({
      status: "loaded",
      pillText: "5h usage: 4%",
      detailText: "detail",
      detailTitle: "GLM Coding Plan Lite",
    })
  })

  it("treats an invalid detail title as a failed retrieval", async () => {
    const multiline = serviceWith(
      adapter("multiline", async () => ({
        pillText: "42%",
        detailText: "detail",
        detailTitle: "two\nlines",
      })),
    )
    await expect(
      multiline.fetchStatus("multiline", { signal: new AbortController().signal }),
    ).resolves.toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })
  })

  it("treats empty or invalid text as a failed retrieval", async () => {
    const empty = serviceWith(
      adapter("empty", async () => ({ pillText: " ", detailText: "detail" })),
    )
    await expect(
      empty.fetchStatus("empty", { signal: new AbortController().signal }),
    ).resolves.toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })

    const multiline = serviceWith(
      adapter("multiline", async () => ({ pillText: "42%\nleft", detailText: "detail" })),
    )
    await expect(
      multiline.fetchStatus("multiline", { signal: new AbortController().signal }),
    ).resolves.toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })
  })

  it("maps expected adapter failures to their safe message and code", async () => {
    const service = serviceWith(
      adapter("provider-a", async () => {
        throw new ProviderAdapterError("Provider timed out", { code: "timeout" })
      }),
    )
    await expect(
      service.fetchStatus("provider-a", { signal: new AbortController().signal }),
    ).resolves.toEqual({
      status: "failed",
      error: { message: "Provider timed out", code: "timeout" },
    })
  })

  it("maps an empty provider failure message to the fixed fallback", async () => {
    const service = serviceWith(
      adapter("provider-a", async () => {
        throw new ProviderAdapterError("")
      }),
    )
    await expect(
      service.fetchStatus("provider-a", { signal: new AbortController().signal }),
    ).resolves.toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })
  })

  it("does not leak unknown error text", async () => {
    const service = serviceWith(
      adapter("provider-a", async () => {
        throw new Error("super-secret-token")
      }),
    )
    const result = await service.fetchStatus("provider-a", {
      signal: new AbortController().signal,
    })
    expect(result).toEqual({
      status: "failed",
      error: { message: GENERIC_FAILURE_MESSAGE },
    })
    expect(JSON.stringify(result)).not.toContain("super-secret-token")
  })

  it("propagates cancellation instead of turning it into a failure", async () => {
    const controller = new AbortController()
    const service = serviceWith(
      adapter(
        "provider-a",
        ({ signal }) =>
          new Promise((_resolve, reject) => {
            if (signal.aborted) {
              reject(abortError())
              return
            }
            signal.addEventListener("abort", () => reject(abortError()), { once: true })
          }),
      ),
    )

    const request = service.fetchStatus("provider-a", { signal: controller.signal })
    controller.abort()
    await expect(request).rejects.toMatchObject({ name: "AbortError" })
  })

  it("does not log adapter text or error details", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined)
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const service = serviceWith(
      adapter("provider-a", async () => {
        throw new ProviderAdapterError("secret detail")
      }),
    )

    await service.fetchStatus("provider-a", { signal: new AbortController().signal })

    expect(log).not.toHaveBeenCalled()
    expect(info).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })
})
