import type { ProviderAdapter } from "../../core/index.ts"
import { DeepSeekBalanceAdapter } from "./adapter.ts"
import type { DeepSeekAdapterDependencies } from "./ports.ts"

export { DEEPSEEK_BALANCE_TIMEOUT_MS, DEEPSEEK_PROVIDER_ID } from "./constants.ts"
export type {
  DeepSeekAdapterDependencies,
  DeepSeekCredentialSource,
  DeepSeekFetch,
  DeepSeekFetchOptions,
  DeepSeekFetchResponse,
} from "./ports.ts"

/**
 * Creates the built-in DeepSeek balance adapter with injected credentials and transport.
 *
 * @param dependencies - The active credential source and HTTP transport for the adapter.
 * @returns A `ProviderAdapter` registered for the official `deepseek` provider.
 */
export function createDeepSeekAdapter(dependencies: DeepSeekAdapterDependencies): ProviderAdapter {
  return new DeepSeekBalanceAdapter(dependencies)
}
