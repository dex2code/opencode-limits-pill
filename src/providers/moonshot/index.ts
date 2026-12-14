import type { ProviderAdapter } from "../../core/index.ts"
import { MoonshotBalanceAdapter } from "./adapter.ts"
import type { MoonshotAdapterDependencies } from "./ports.ts"

export { MOONSHOT_AI_CN, MOONSHOT_AI_GLOBAL, MOONSHOT_BALANCE_TIMEOUT_MS } from "./constants.ts"
export type {
  MoonshotAdapterDependencies,
  MoonshotCredentialSource,
  MoonshotFetch,
  MoonshotFetchOptions,
  MoonshotFetchResponse,
  MoonshotPlatform,
} from "./ports.ts"
export type { MoonshotRoundedAmount } from "./round.ts"
export { roundToHundredths } from "./round.ts"

/**
 * Creates the built-in Moonshot balance adapter for one platform instance.
 *
 * The platform argument fixes the instance's identity, endpoint, currency, and failure
 * messages; the dependencies carry its credential source and HTTP transport.
 *
 * @param platform - The platform configuration (`MOONSHOT_AI_GLOBAL` or `MOONSHOT_AI_CN`).
 * @param dependencies - The credential source and HTTP transport injected at composition.
 * @returns A `ProviderAdapter` registered for the platform's exact provider ID.
 */
export function createMoonshotBalanceAdapter(
  platform: MoonshotAdapterDependencies["platform"],
  dependencies: MoonshotAdapterDependencies,
): ProviderAdapter {
  return new MoonshotBalanceAdapter({ ...dependencies, platform })
}
