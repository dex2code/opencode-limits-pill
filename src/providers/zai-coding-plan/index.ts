import type { ProviderAdapter } from "../../core/index.ts"
import { ZaiCodingPlanUsageAdapter } from "./adapter.ts"
import type { ZaiCodingPlanAdapterDependencies } from "./ports.ts"

export {
  ZAI_CODING_PLAN_PROVIDER_ID,
  ZAI_CODING_PLAN_USAGE_TIMEOUT_MS,
} from "./constants.ts"
export type {
  ZaiCodingPlanAdapterDependencies,
  ZaiCodingPlanClock,
  ZaiCodingPlanCredentialSource,
  ZaiCodingPlanFetch,
  ZaiCodingPlanFetchOptions,
  ZaiCodingPlanFetchResponse,
} from "./ports.ts"

/**
 * Creates the built-in Z.AI Coding Plan adapter with injected credentials, transport, and
 * clock.
 *
 * @param dependencies - The active credential source, HTTP transport, and clock for the adapter.
 * @returns A `ProviderAdapter` registered for the official `zai-coding-plan` provider.
 */
export function createZaiCodingPlanAdapter(
  dependencies: ZaiCodingPlanAdapterDependencies,
): ProviderAdapter {
  return new ZaiCodingPlanUsageAdapter(dependencies)
}
