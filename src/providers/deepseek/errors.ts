import { ProviderAdapterError } from "../../core/index.ts"
import { DEEPSEEK_FAILURE_CODES, DEEPSEEK_FAILURE_MESSAGES } from "./constants.ts"

/**
 * The expected DeepSeek failure categories.
 */
export type DeepSeekFailureKind = keyof typeof DEEPSEEK_FAILURE_CODES

/**
 * Creates a safe DeepSeek adapter failure with a fixed message and stable code.
 *
 * Raw provider causes are intentionally not attached so secrets and response bodies cannot
 * cross the adapter boundary.
 */
export function createDeepSeekFailure(kind: DeepSeekFailureKind): ProviderAdapterError {
  return new ProviderAdapterError(DEEPSEEK_FAILURE_MESSAGES[kind], {
    code: DEEPSEEK_FAILURE_CODES[kind],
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
