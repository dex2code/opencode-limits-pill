import { describe, expect, it } from "vitest"
import { type ProviderAdapter, ProviderAdapterError } from "../../src/core/index.ts"

/**
 * A factory for the same adapter in each behavior the contract suite needs.
 */
export interface AdapterContractHarness {
  readonly success: () => ProviderAdapter
  readonly failure: () => ProviderAdapter
  readonly slow: () => ProviderAdapter
  readonly secret: string
}

/**
 * Runs the provider adapter contract suite against one adapter family.
 */
export function runAdapterContractSuite(name: string, harness: AdapterContractHarness): void {
  describe(name, () => {
    it("returns non-empty single-line pill text and non-empty detail text", async () => {
      const payload = await harness.success().fetchStatus({ signal: new AbortController().signal })

      expect(payload.pillText.trim().length).toBeGreaterThan(0)
      expect(payload.pillText).not.toMatch(/[\r\n]/)
      expect(payload.detailText.trim().length).toBeGreaterThan(0)
    })

    it("reports a user-facing error for an expected failure", async () => {
      await expect(
        harness.failure().fetchStatus({ signal: new AbortController().signal }),
      ).rejects.toBeInstanceOf(ProviderAdapterError)
    })

    it("honors AbortSignal", async () => {
      const controller = new AbortController()
      const adapter = harness.slow()
      const request = adapter.fetchStatus({ signal: controller.signal })
      controller.abort()

      await expect(request).rejects.toMatchObject({ name: "AbortError" })
    })

    it("does not leak secrets in its error message", async () => {
      try {
        await harness.failure().fetchStatus({ signal: new AbortController().signal })
        throw new Error("Expected the failure adapter to throw.")
      } catch (error) {
        expect(String((error as Error).message)).not.toContain(harness.secret)
      }
    })

    it("is deterministic for the same inputs", async () => {
      const first = await harness.success().fetchStatus({ signal: new AbortController().signal })
      const second = await harness.success().fetchStatus({ signal: new AbortController().signal })

      expect(first).toEqual(second)
    })
  })
}
