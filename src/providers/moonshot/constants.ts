/**
 * Moonshot provider-specific wire, display, timeout, and failure constants.
 */

import type { MoonshotPlatform } from "./ports.ts"

/**
 * The global Moonshot Open Platform configuration served by the `moonshotai` adapter.
 */
export const MOONSHOT_AI_GLOBAL: MoonshotPlatform = {
  providerID: "moonshotai",
  displayName: "Moonshot AI",
  balanceUrl: "https://api.moonshot.ai/v1/users/me/balance",
  currencyCode: "USD",
  currencySymbol: "$",
}

/**
 * The China Moonshot Open Platform configuration served by the `moonshotai-cn` adapter.
 */
export const MOONSHOT_AI_CN: MoonshotPlatform = {
  providerID: "moonshotai-cn",
  displayName: "Moonshot AI (China)",
  balanceUrl: "https://api.moonshot.cn/v1/users/me/balance",
  currencyCode: "CNY",
  currencySymbol: "¥",
}

/** The hard upper bound in milliseconds for the whole retrieval, including credential resolution. */
export const MOONSHOT_BALANCE_TIMEOUT_MS = 10_000

/** The HTTP method used for the balance request. */
export const MOONSHOT_BALANCE_METHOD = "GET"

/** The request header requesting a JSON response. */
export const MOONSHOT_ACCEPT_HEADER = "Accept"

/** The response media type requested from the balance endpoint. */
export const MOONSHOT_ACCEPT_VALUE = "application/json"

/** The request header carrying the bearer credential. */
export const MOONSHOT_AUTHORIZATION_HEADER = "Authorization"

/** The authorization scheme prefix placed before the API key. */
export const MOONSHOT_AUTHORIZATION_SCHEME = "Bearer "

/** HTTP status numbers used to classify Moonshot balance responses. */
export const MOONSHOT_HTTP_STATUS = {
  ok: 200,
  unauthorized: 401,
  forbidden: 403,
  rateLimited: 429,
  serverErrorMin: 500,
  serverErrorMax: 599,
} as const

/** Wire field names of the Moonshot balance response. */
export const MOONSHOT_RESPONSE_FIELDS = {
  code: "code",
  data: "data",
  availableBalance: "available_balance",
  voucherBalance: "voucher_balance",
  cashBalance: "cash_balance",
} as const

/** Pill text shown when the reported available balance cannot fund API calls. */
export const MOONSHOT_INSUFFICIENT_PILL = "Insufficient balance"

/** Labels for the three balance detail lines in the modal. */
export const MOONSHOT_DETAIL_LABELS = {
  availableBalance: "Available balance:",
  voucherBalance: "Voucher balance:",
  cashBalance: "Cash balance:",
} as const

/** Separator placed between detail lines in the modal. */
export const MOONSHOT_DETAIL_LINE_SEPARATOR = "\n"

/** Separator placed between the balance block and the sufficiency line in the modal. */
export const MOONSHOT_DETAIL_BLOCK_SEPARATOR = "\n\n"

/** Prefix for the final sufficiency line in the modal. */
export const MOONSHOT_SUFFICIENCY_PREFIX = "Sufficient for API calls: "

/** Value appended to the sufficiency prefix when the available balance funds API calls. */
export const MOONSHOT_SUFFICIENCY_YES = "Yes"

/** Value appended to the sufficiency prefix when the available balance cannot fund API calls. */
export const MOONSHOT_SUFFICIENCY_NO = "No"

/**
 * The expected Moonshot failure categories.
 */
export type MoonshotFailureKind = keyof typeof MOONSHOT_FAILURE_MESSAGES

/**
 * Safe user-facing failure messages per kind, parameterized by the platform display name.
 * They never include credentials, headers, or response bodies.
 */
export const MOONSHOT_FAILURE_MESSAGES = {
  credentialMissing: (displayName: string) =>
    `${displayName} API key is not configured. Connect the ${displayName} provider in OpenCode.`,
  credentialRejected: (displayName: string) =>
    `${displayName} rejected the API key. Reconnect the ${displayName} provider in OpenCode.`,
  rateLimited: (displayName: string) => `${displayName} rate limit reached. Try again later.`,
  unavailable: (displayName: string) =>
    `${displayName} is temporarily unavailable. Try again later.`,
  unexpectedResponse: (displayName: string) =>
    `${displayName} returned an unexpected balance response.`,
  providerErrorCode: (displayName: string, code: number) =>
    `${displayName} reported error code ${code} for the balance request.`,
  invalidJson: (displayName: string) =>
    `${displayName} returned a response that was not valid JSON.`,
  unexpectedStatus: (displayName: string, status: number) =>
    `${displayName} returned unexpected HTTP status ${status}.`,
} as const

/**
 * Stable failure-code suffixes paired with each safe message; the full code is
 * `<providerID>.<suffix>` built from the instance's provider ID.
 */
export const MOONSHOT_FAILURE_CODE_SUFFIXES = {
  credentialMissing: "credential_missing",
  credentialRejected: "credential_rejected",
  rateLimited: "rate_limited",
  unavailable: "unavailable",
  unexpectedResponse: "unexpected_response",
  providerErrorCode: "provider_error_code",
  invalidJson: "invalid_json",
  unexpectedStatus: "unexpected_status",
} as const
