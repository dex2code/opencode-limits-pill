import { ProviderAdapterError } from "../../core/index.ts"
import { ZAI_FAILURE_CODES, ZAI_FAILURE_MESSAGES } from "./constants.ts"

/**
 * The expected Z.AI Coding Plan failure categories.
 */
export type ZaiCodingPlanFailureKind = keyof typeof ZAI_FAILURE_CODES

/**
 * Creates a safe Z.AI Coding Plan adapter failure with a fixed message and stable code.
 *
 * Raw provider causes, credentials, headers, response bodies, and provider-supplied
 * messages are intentionally not attached so no sensitive material can cross the adapter
 * boundary.
 */
export function createZaiCodingPlanFailure(kind: ZaiCodingPlanFailureKind): ProviderAdapterError {
  return new ProviderAdapterError(ZAI_FAILURE_MESSAGES[kind], {
    code: ZAI_FAILURE_CODES[kind],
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
