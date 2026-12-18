import { isValidEnvelopeCode, isValidHttpStatus, ProviderAdapterError } from "../../core/index.ts"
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
 * The value-bearing kinds interpolate their numeric parameter (envelope code, HTTP status)
 * only after the corresponding core guard passes; an invalid or missing parameter falls back
 * to the platform's frozen structural-anomaly kind so an unvalidated value can never reach
 * the message. Raw provider causes are intentionally not attached so credentials, headers,
 * and response bodies cannot cross the adapter boundary.
 */
export function createMoonshotFailure(
  platform: MoonshotPlatform,
  kind: MoonshotFailureKind,
  value?: number,
): ProviderAdapterError {
  if (kind === "providerErrorCode") {
    if (!isValidEnvelopeCode(value)) {
      return createMoonshotFailure(platform, "unexpectedResponse")
    }
    return new ProviderAdapterError(
      MOONSHOT_FAILURE_MESSAGES.providerErrorCode(platform.displayName, value),
      { code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES.providerErrorCode}` },
    )
  }
  if (kind === "unexpectedStatus") {
    if (!isValidHttpStatus(value)) {
      return createMoonshotFailure(platform, "unexpectedResponse")
    }
    return new ProviderAdapterError(
      MOONSHOT_FAILURE_MESSAGES.unexpectedStatus(platform.displayName, value),
      { code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES.unexpectedStatus}` },
    )
  }
  return new ProviderAdapterError(MOONSHOT_FAILURE_MESSAGES[kind](platform.displayName), {
    code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES[kind]}`,
  })
}
