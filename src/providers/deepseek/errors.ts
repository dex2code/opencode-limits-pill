import { isValidHttpStatus, ProviderAdapterError } from "../../core/index.ts"
import { DEEPSEEK_FAILURE_CODES, DEEPSEEK_FAILURE_MESSAGES } from "./constants.ts"

/**
 * The expected DeepSeek failure categories.
 */
export type DeepSeekFailureKind = keyof typeof DEEPSEEK_FAILURE_CODES

/**
 * Creates a safe DeepSeek adapter failure with a fixed message and stable code.
 *
 * The status-bearing kind interpolates its numeric parameter only after the core HTTP-status
 * guard passes; an invalid or missing parameter falls back to the frozen structural-anomaly
 * kind so an unvalidated value can never reach the message. Raw provider causes are
 * intentionally not attached so secrets and response bodies cannot cross the adapter
 * boundary.
 */
export function createDeepSeekFailure(
  kind: DeepSeekFailureKind,
  value?: number,
): ProviderAdapterError {
  if (kind === "unexpectedStatus") {
    if (!isValidHttpStatus(value)) {
      return createDeepSeekFailure("unexpectedResponse")
    }
    return new ProviderAdapterError(DEEPSEEK_FAILURE_MESSAGES.unexpectedStatus(value), {
      code: DEEPSEEK_FAILURE_CODES.unexpectedStatus,
    })
  }
  return new ProviderAdapterError(DEEPSEEK_FAILURE_MESSAGES[kind], {
    code: DEEPSEEK_FAILURE_CODES[kind],
  })
}
