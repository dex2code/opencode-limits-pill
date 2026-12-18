import { createAbortError, isAbortError, isValidHttpStatus } from "../../core/index.ts"
import { type DeepSeekBalance, decodeDeepSeekBalance } from "./balance.ts"
import {
  DEEPSEEK_ACCEPT_HEADER,
  DEEPSEEK_ACCEPT_VALUE,
  DEEPSEEK_AUTHORIZATION_HEADER,
  DEEPSEEK_AUTHORIZATION_SCHEME,
  DEEPSEEK_BALANCE_METHOD,
  DEEPSEEK_BALANCE_URL,
  DEEPSEEK_HTTP_STATUS,
} from "./constants.ts"
import { createDeepSeekFailure } from "./errors.ts"
import type { DeepSeekFetch } from "./ports.ts"

/**
 * The inputs for one DeepSeek balance HTTP retrieval.
 */
export interface FetchDeepSeekBalanceInput {
  /** The active API key used only for this request. */
  readonly apiKey: string
  /** Cancels the request. */
  readonly signal: AbortSignal
  /** The injected HTTP transport. */
  readonly fetch: DeepSeekFetch
}

function mapFailureStatus(status: number): void {
  if (status === DEEPSEEK_HTTP_STATUS.unauthorized || status === DEEPSEEK_HTTP_STATUS.forbidden) {
    throw createDeepSeekFailure("credentialRejected")
  }
  if (status === DEEPSEEK_HTTP_STATUS.insufficientBalance) {
    throw createDeepSeekFailure("insufficientBalance")
  }
  if (status === DEEPSEEK_HTTP_STATUS.rateLimited) {
    throw createDeepSeekFailure("rateLimited")
  }
  if (
    status >= DEEPSEEK_HTTP_STATUS.serverErrorMin &&
    status <= DEEPSEEK_HTTP_STATUS.serverErrorMax
  ) {
    throw createDeepSeekFailure("unavailable")
  }
  if (isValidHttpStatus(status)) {
    throw createDeepSeekFailure("unexpectedStatus", status)
  }
  throw createDeepSeekFailure("unexpectedResponse")
}

/**
 * Retrieves and validates the current DeepSeek balance from the fixed official endpoint.
 *
 * HTTP statuses, transport failures, and malformed responses become safe provider errors;
 * caller cancellation rejects with an abort error.
 */
export async function fetchDeepSeekBalance(
  input: FetchDeepSeekBalanceInput,
): Promise<DeepSeekBalance> {
  if (input.signal.aborted) throw createAbortError()

  let response: Awaited<ReturnType<DeepSeekFetch>>
  try {
    response = await input.fetch(DEEPSEEK_BALANCE_URL, {
      method: DEEPSEEK_BALANCE_METHOD,
      headers: {
        [DEEPSEEK_AUTHORIZATION_HEADER]: `${DEEPSEEK_AUTHORIZATION_SCHEME}${input.apiKey}`,
        [DEEPSEEK_ACCEPT_HEADER]: DEEPSEEK_ACCEPT_VALUE,
      },
      signal: input.signal,
    })
  } catch (error) {
    if (input.signal.aborted || isAbortError(error)) throw createAbortError()
    throw createDeepSeekFailure("unavailable")
  }

  if (input.signal.aborted) throw createAbortError()
  if (response.status !== DEEPSEEK_HTTP_STATUS.ok) mapFailureStatus(response.status)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    if (input.signal.aborted) throw createAbortError()
    throw createDeepSeekFailure("invalidJson")
  }
  if (input.signal.aborted) throw createAbortError()

  const balance = decodeDeepSeekBalance(body)
  if (balance === undefined) throw createDeepSeekFailure("unexpectedResponse")
  return balance
}
