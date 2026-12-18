/**
 * DeepSeek provider-specific wire, display, timeout, and failure constants.
 */

/** The official OpenCode provider identifier served by this adapter. */
export const DEEPSEEK_PROVIDER_ID = "deepseek"

/** The fixed DeepSeek Open Platform balance endpoint; provider base URL overrides are ignored. */
export const DEEPSEEK_BALANCE_URL = "https://api.deepseek.com/user/balance"

/** The HTTP method used for the balance request. */
export const DEEPSEEK_BALANCE_METHOD = "GET"

/** The hard upper bound in milliseconds for the whole retrieval, including credential resolution. */
export const DEEPSEEK_BALANCE_TIMEOUT_MS = 10_000

/** The request header requesting a JSON response. */
export const DEEPSEEK_ACCEPT_HEADER = "Accept"

/** The response media type requested from the balance endpoint. */
export const DEEPSEEK_ACCEPT_VALUE = "application/json"

/** The request header carrying the bearer credential. */
export const DEEPSEEK_AUTHORIZATION_HEADER = "Authorization"

/** The authorization scheme prefix placed before the API key. */
export const DEEPSEEK_AUTHORIZATION_SCHEME = "Bearer "

/** Wire field names of the DeepSeek balance response. */
export const DEEPSEEK_RESPONSE_FIELDS = {
  isAvailable: "is_available",
  balanceInfos: "balance_infos",
  currency: "currency",
  totalBalance: "total_balance",
  grantedBalance: "granted_balance",
  toppedUpBalance: "topped_up_balance",
} as const

/** Pattern for the three-letter uppercase currency code accepted from DeepSeek. */
export const DEEPSEEK_CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/

/** Pattern for the non-negative decimal amount strings accepted from DeepSeek. */
export const DEEPSEEK_AMOUNT_PATTERN = /^\d+(?:\.\d+)?$/

/** Currency-code-to-symbol prefixes for formatted amounts; unlisted codes use the fallback suffix. */
export const DEEPSEEK_CURRENCY_PREFIXES: Readonly<Record<string, string>> = {
  USD: "$",
  CNY: "¥",
}

/** Separator placed between an unmapped currency code and its amount. */
export const DEEPSEEK_FALLBACK_CURRENCY_SUFFIX = " "

/** Separator placed between formatted currency totals in the pill. */
export const DEEPSEEK_CURRENCY_SEPARATOR = " · "

/** Pill text shown when DeepSeek reports the account as insufficient for API calls. */
export const DEEPSEEK_INSUFFICIENT_PILL = "Insufficient balance"

/** Labels for the per-currency detail lines in the modal. */
export const DEEPSEEK_DETAIL_LABELS = {
  totalBalance: "Total balance:",
  grantedBalance: "Granted balance:",
  toppedUpBalance: "Topped-up balance:",
} as const

/** Separator placed between detail lines within one currency block. */
export const DEEPSEEK_DETAIL_LINE_SEPARATOR = "\n"

/** Separator placed between per-currency blocks in the modal. */
export const DEEPSEEK_DETAIL_BLOCK_SEPARATOR = "\n\n"

/** Prefix for the final sufficiency line in the modal. */
export const DEEPSEEK_SUFFICIENCY_PREFIX = "Sufficient for API calls: "

/** Value appended to the sufficiency prefix when DeepSeek reports API calls as allowed. */
export const DEEPSEEK_SUFFICIENCY_YES = "Yes"

/** Value appended to the sufficiency prefix when DeepSeek reports API calls as disallowed. */
export const DEEPSEEK_SUFFICIENCY_NO = "No"

/** HTTP status numbers used to classify DeepSeek balance responses. */
export const DEEPSEEK_HTTP_STATUS = {
  ok: 200,
  unauthorized: 401,
  forbidden: 403,
  insufficientBalance: 402,
  rateLimited: 429,
  serverErrorMin: 500,
  serverErrorMax: 599,
} as const

/** Safe user-facing failure messages; never include credentials, headers, or response bodies. */
export const DEEPSEEK_FAILURE_MESSAGES = {
  credentialMissing:
    "DeepSeek API key is not configured. Connect the DeepSeek provider in OpenCode.",
  credentialRejected: "DeepSeek rejected the API key. Reconnect the DeepSeek provider in OpenCode.",
  insufficientBalance: "DeepSeek reports insufficient balance.",
  rateLimited: "DeepSeek rate limit reached. Try again later.",
  unavailable: "DeepSeek is temporarily unavailable. Try again later.",
  unexpectedResponse: "DeepSeek returned an unexpected balance response.",
  invalidJson: "DeepSeek returned a response that was not valid JSON.",
  unexpectedStatus: (status: number) => `DeepSeek returned unexpected HTTP status ${status}.`,
} as const

/** Stable failure codes paired with each safe DeepSeek failure message. */
export const DEEPSEEK_FAILURE_CODES = {
  credentialMissing: "deepseek.credential_missing",
  credentialRejected: "deepseek.credential_rejected",
  insufficientBalance: "deepseek.insufficient_balance",
  rateLimited: "deepseek.rate_limited",
  unavailable: "deepseek.unavailable",
  unexpectedResponse: "deepseek.unexpected_response",
  invalidJson: "deepseek.invalid_json",
  unexpectedStatus: "deepseek.unexpected_status",
} as const
