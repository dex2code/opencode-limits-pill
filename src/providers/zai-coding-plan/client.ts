import { createAbortError, isAbortError, isValidHttpStatus } from "../../core/index.ts"
import {
  ZAI_ACCEPT_LANGUAGE_HEADER,
  ZAI_ACCEPT_LANGUAGE_VALUE,
  ZAI_AUTHORIZATION_HEADER,
  ZAI_CODING_PLAN_USAGE_METHOD,
  ZAI_CODING_PLAN_USAGE_URL,
  ZAI_CONTENT_TYPE_HEADER,
  ZAI_CONTENT_TYPE_VALUE,
  ZAI_HTTP_STATUS,
} from "./constants.ts"
import { createZaiCodingPlanFailure } from "./errors.ts"
import type { ZaiCodingPlanFetch } from "./ports.ts"
import {
  decodeZaiCodingPlanUsage,
  type ZaiCodingPlanDecodeResult,
  type ZaiCodingPlanUsage,
} from "./usage.ts"

/**
 * The inputs for one Z.AI Coding Plan quota HTTP retrieval.
 */
export interface FetchZaiCodingPlanUsageInput {
  /** The active API key used only for this request; sent as the raw authorization value. */
  readonly apiKey: string
  /** Cancels the request. */
  readonly signal: AbortSignal
  /** The injected HTTP transport. */
  readonly fetch: ZaiCodingPlanFetch
}

function mapFailureStatus(status: number): void {
  if (status === ZAI_HTTP_STATUS.unauthorized || status === ZAI_HTTP_STATUS.forbidden) {
    throw createZaiCodingPlanFailure("credentialRejected")
  }
  if (status === ZAI_HTTP_STATUS.rateLimited) {
    throw createZaiCodingPlanFailure("rateLimited")
  }
  if (status >= ZAI_HTTP_STATUS.serverErrorMin && status <= ZAI_HTTP_STATUS.serverErrorMax) {
    throw createZaiCodingPlanFailure("unavailable")
  }
  if (isValidHttpStatus(status)) {
    throw createZaiCodingPlanFailure("unexpectedStatus", status)
  }
  throw createZaiCodingPlanFailure("unexpectedResponse")
}

function decodeOrThrow(result: ZaiCodingPlanDecodeResult): ZaiCodingPlanUsage {
  if (result.kind === "failure") {
    throw createZaiCodingPlanFailure(result.failure, result.code)
  }
  return result.usage
}

/**
 * Retrieves and validates the current Z.AI Coding Plan quota windows from the fixed
 * official endpoint.
 *
 * HTTP statuses, transport failures, and envelope/validation problems become safe provider
 * errors; caller cancellation rejects with an abort error.
 */
export async function fetchZaiCodingPlanUsage(
  input: FetchZaiCodingPlanUsageInput,
): Promise<ZaiCodingPlanUsage> {
  if (input.signal.aborted) throw createAbortError()

  let response: Awaited<ReturnType<ZaiCodingPlanFetch>>
  try {
    response = await input.fetch(ZAI_CODING_PLAN_USAGE_URL, {
      method: ZAI_CODING_PLAN_USAGE_METHOD,
      headers: {
        [ZAI_AUTHORIZATION_HEADER]: input.apiKey,
        [ZAI_ACCEPT_LANGUAGE_HEADER]: ZAI_ACCEPT_LANGUAGE_VALUE,
        [ZAI_CONTENT_TYPE_HEADER]: ZAI_CONTENT_TYPE_VALUE,
      },
      signal: input.signal,
    })
  } catch (error) {
    if (input.signal.aborted || isAbortError(error)) throw createAbortError()
    throw createZaiCodingPlanFailure("unavailable")
  }

  if (input.signal.aborted) throw createAbortError()
  if (response.status !== ZAI_HTTP_STATUS.ok) mapFailureStatus(response.status)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    if (input.signal.aborted) throw createAbortError()
    throw createZaiCodingPlanFailure("invalidJson")
  }
  if (input.signal.aborted) throw createAbortError()

  return decodeOrThrow(decodeZaiCodingPlanUsage(body))
}
