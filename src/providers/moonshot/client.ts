import { createAbortError, isAbortError, isValidHttpStatus } from "../../core/index.ts"
import { decodeMoonshotBalance, type MoonshotBalance } from "./balance.ts"
import {
  MOONSHOT_ACCEPT_HEADER,
  MOONSHOT_ACCEPT_VALUE,
  MOONSHOT_AUTHORIZATION_HEADER,
  MOONSHOT_AUTHORIZATION_SCHEME,
  MOONSHOT_BALANCE_METHOD,
  MOONSHOT_HTTP_STATUS,
} from "./constants.ts"
import { createMoonshotFailure } from "./errors.ts"
import type { MoonshotFetch, MoonshotPlatform } from "./ports.ts"

/**
 * The inputs for one Moonshot balance HTTP retrieval.
 */
export interface FetchMoonshotBalanceInput {
  /** The platform configuration fixing the endpoint and failure messages. */
  readonly platform: MoonshotPlatform
  /** The active API key used only for this request. */
  readonly apiKey: string
  /** Cancels the request. */
  readonly signal: AbortSignal
  /** The injected HTTP transport. */
  readonly fetch: MoonshotFetch
}

function mapFailureStatus(platform: MoonshotPlatform, status: number): void {
  if (status === MOONSHOT_HTTP_STATUS.unauthorized || status === MOONSHOT_HTTP_STATUS.forbidden) {
    throw createMoonshotFailure(platform, "credentialRejected")
  }
  if (status === MOONSHOT_HTTP_STATUS.rateLimited) {
    throw createMoonshotFailure(platform, "rateLimited")
  }
  if (
    status >= MOONSHOT_HTTP_STATUS.serverErrorMin &&
    status <= MOONSHOT_HTTP_STATUS.serverErrorMax
  ) {
    throw createMoonshotFailure(platform, "unavailable")
  }
  if (isValidHttpStatus(status)) {
    throw createMoonshotFailure(platform, "unexpectedStatus", status)
  }
  throw createMoonshotFailure(platform, "unexpectedResponse")
}

/**
 * Retrieves and validates the current Moonshot balance from the platform's fixed endpoint.
 *
 * Provider `settings.baseURL` overrides and custom endpoints are never consulted. HTTP
 * statuses, transport failures, and malformed responses become safe platform errors; caller
 * cancellation rejects with an abort error. There are no retries and no cache.
 */
export async function fetchMoonshotBalance(
  input: FetchMoonshotBalanceInput,
): Promise<MoonshotBalance> {
  if (input.signal.aborted) throw createAbortError()

  let response: Awaited<ReturnType<MoonshotFetch>>
  try {
    response = await input.fetch(input.platform.balanceUrl, {
      method: MOONSHOT_BALANCE_METHOD,
      headers: {
        [MOONSHOT_AUTHORIZATION_HEADER]: `${MOONSHOT_AUTHORIZATION_SCHEME}${input.apiKey}`,
        [MOONSHOT_ACCEPT_HEADER]: MOONSHOT_ACCEPT_VALUE,
      },
      signal: input.signal,
    })
  } catch (error) {
    if (input.signal.aborted || isAbortError(error)) throw createAbortError()
    throw createMoonshotFailure(input.platform, "unavailable")
  }

  if (input.signal.aborted) throw createAbortError()
  if (response.status !== MOONSHOT_HTTP_STATUS.ok) mapFailureStatus(input.platform, response.status)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    if (input.signal.aborted) throw createAbortError()
    throw createMoonshotFailure(input.platform, "invalidJson")
  }
  if (input.signal.aborted) throw createAbortError()

  const result = decodeMoonshotBalance(body)
  if (result.kind === "balance") return result.balance
  if (result.kind === "providerError") {
    throw createMoonshotFailure(input.platform, "providerErrorCode", result.code)
  }
  throw createMoonshotFailure(input.platform, "unexpectedResponse")
}
