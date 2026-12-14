import { ProviderAdapterError } from "../../core/index.ts"
import {
  MOONSHOT_FAILURE_CODE_SUFFIXES,
  MOONSHOT_FAILURE_MESSAGES,
  type MoonshotFailureKind,
} from "./constants.ts"
import type { MoonshotPlatform } from "./ports.ts"

/**
 * Creates a safe Moonshot adapter failure with the platform's fixed message and the stable
 * `<providerID>.<kind>` code.
 *
 * Raw provider causes are intentionally not attached so credentials, headers, and response
 * bodies cannot cross the adapter boundary.
 */
export function createMoonshotFailure(
  platform: MoonshotPlatform,
  kind: MoonshotFailureKind,
): ProviderAdapterError {
  return new ProviderAdapterError(MOONSHOT_FAILURE_MESSAGES[kind](platform.displayName), {
    code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES[kind]}`,
  })
}

/**
 * Creates an error shaped like a cancellation.
 */
export function createAbortError(): Error {
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}
