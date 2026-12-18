import { isValidEnvelopeCode, isValidHttpStatus, ProviderAdapterError } from "../../core/index.ts"
import { ZAI_FAILURE_CODES, ZAI_FAILURE_MESSAGES } from "./constants.ts"

/**
 * The expected Z.AI Coding Plan failure categories.
 */
export type ZaiCodingPlanFailureKind = keyof typeof ZAI_FAILURE_CODES

/**
 * Creates a safe Z.AI Coding Plan adapter failure with a fixed message and stable code.
 *
 * The value-bearing kinds interpolate their numeric parameter (envelope code, HTTP status)
 * only after the corresponding core guard passes; an invalid or missing parameter falls
 * back to the frozen structural-anomaly kind so an unvalidated value can never reach the
 * message. Raw provider causes, credentials, headers, response bodies, and provider-supplied
 * messages are intentionally not attached so no sensitive material can cross the adapter
 * boundary.
 */
export function createZaiCodingPlanFailure(
  kind: ZaiCodingPlanFailureKind,
  value?: number,
): ProviderAdapterError {
  if (kind === "providerErrorCode") {
    if (!isValidEnvelopeCode(value)) {
      return createZaiCodingPlanFailure("unexpectedResponse")
    }
    return new ProviderAdapterError(ZAI_FAILURE_MESSAGES.providerErrorCode(value), {
      code: ZAI_FAILURE_CODES.providerErrorCode,
    })
  }
  if (kind === "unexpectedStatus") {
    if (!isValidHttpStatus(value)) {
      return createZaiCodingPlanFailure("unexpectedResponse")
    }
    return new ProviderAdapterError(ZAI_FAILURE_MESSAGES.unexpectedStatus(value), {
      code: ZAI_FAILURE_CODES.unexpectedStatus,
    })
  }
  return new ProviderAdapterError(ZAI_FAILURE_MESSAGES[kind], {
    code: ZAI_FAILURE_CODES[kind],
  })
}
