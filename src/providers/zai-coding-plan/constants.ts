/**
 * Z.AI Coding Plan provider-specific wire, display, timeout, and failure constants.
 */

/** The official OpenCode provider identifier served by this adapter. */
export const ZAI_CODING_PLAN_PROVIDER_ID = "zai-coding-plan"

/** The fixed Z.AI quota endpoint; provider base URL overrides are ignored. */
export const ZAI_CODING_PLAN_USAGE_URL = "https://api.z.ai/api/monitor/usage/quota/limit"

/** The HTTP method used for the quota request. */
export const ZAI_CODING_PLAN_USAGE_METHOD = "GET"

/** The hard upper bound in milliseconds for the whole retrieval, including credential resolution. */
export const ZAI_CODING_PLAN_USAGE_TIMEOUT_MS = 10_000

/** The request header carrying the raw API credential (no Bearer prefix). */
export const ZAI_AUTHORIZATION_HEADER = "Authorization"

/** The request header asking Z.AI for English content where supported. */
export const ZAI_ACCEPT_LANGUAGE_HEADER = "Accept-Language"

/** The language value requested from the quota endpoint. */
export const ZAI_ACCEPT_LANGUAGE_VALUE = "en-US,en"

/** The request header declaring the request media type. */
export const ZAI_CONTENT_TYPE_HEADER = "Content-Type"

/** The media type declared for the quota request. */
export const ZAI_CONTENT_TYPE_VALUE = "application/json"

/** Wire field names of the Z.AI quota envelope. */
export const ZAI_ENVELOPE_FIELDS = {
  success: "success",
  code: "code",
  data: "data",
  level: "level",
  limits: "limits",
} as const

/** Wire field names of one quota limit entry. */
export const ZAI_ENTRY_FIELDS = {
  type: "type",
  unit: "unit",
  number: "number",
  usage: "usage",
  currentValue: "currentValue",
  remaining: "remaining",
  percentage: "percentage",
  nextResetTime: "nextResetTime",
} as const

/** The only quota entry kind this adapter recognizes. */
export const ZAI_ENTRY_TYPE_CREDIT_LIMIT = "CREDIT_LIMIT"

/** The window pair identifying the rolling 5-hour credit window. */
export const ZAI_FIVE_HOUR_WINDOW = { unit: 3, number: 5 } as const

/** The window pair identifying the weekly credit window. */
export const ZAI_WEEKLY_WINDOW = { unit: 6, number: 1 } as const

/** The envelope code reporting a successful quota response. */
export const ZAI_ENVELOPE_SUCCESS_CODE = 200

/** The envelope code reporting that the API key was rejected. */
export const ZAI_ENVELOPE_KEY_REJECTED_CODE = 1000

/** The envelope code reporting a key without an associated personal coding plan. */
export const ZAI_ENVELOPE_NO_PLAN_CODE = 1113

/** Tier labels for the subscription title; unlisted tiers fall back to the generic title. */
export const ZAI_TIER_LABELS: Readonly<Record<string, string>> = {
  lite: "Lite",
  pro: "Pro",
  max: "Max",
}

/** The subscription title used when the tier is missing or unrecognized. */
export const ZAI_GENERIC_SUBSCRIPTION_TITLE = "GLM Coding Plan"

/** Pill prefix followed by the 5-hour window's used percentage. */
export const ZAI_PILL_PREFIX = "5h usage: "

/** Suffix appended to the pill percentage. */
export const ZAI_PILL_PERCENT_SUFFIX = "%"

/** Headings for the two usage-window blocks in the modal. */
export const ZAI_WINDOW_HEADINGS = {
  fiveHour: "5-hour window",
  weekly: "Weekly window",
} as const

/** Labels and separators for the modal usage lines. */
export const ZAI_DETAIL_LABELS = {
  usedPrefix: "Used: ",
  usedSeparator: " / ",
  creditsSuffix: " credits (",
  lineSeparator: "\n",
  blockSeparator: "\n\n",
} as const

/** Labels and separators for the modal reset lines. */
export const ZAI_RESET_LABELS = {
  relativePrefix: "Resets in ",
  absolutePrefix: "Resets: ",
  instantPrefix: "(",
  instantSuffix: " UTC)",
  unitSuffixes: { day: "d ", hour: "h ", minute: "m" },
} as const

/** The digit grouped into credit figures every three integer digits. */
export const ZAI_GROUP_SEPARATOR = ","

/** Milliseconds per minute, hour, and day for relative reset countdowns. */
export const ZAI_TIME_MS = {
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
} as const

/** HTTP status numbers used to classify Z.AI quota responses. */
export const ZAI_HTTP_STATUS = {
  ok: 200,
  unauthorized: 401,
  forbidden: 403,
  rateLimited: 429,
  serverErrorMin: 500,
  serverErrorMax: 599,
} as const

/** Safe user-facing failure messages; never include credentials, headers, bodies, or provider msg. */
export const ZAI_FAILURE_MESSAGES = {
  credentialMissing:
    "Z.AI Coding Plan API key is not configured. Connect the Z.AI Coding Plan provider in OpenCode.",
  credentialRejected:
    "Z.AI rejected the API key. Reconnect the Z.AI Coding Plan provider in OpenCode.",
  noPlan: "The API key is not associated with a GLM Coding Plan.",
  rateLimited: "Z.AI rate limit reached. Try again later.",
  unavailable: "Z.AI is temporarily unavailable. Try again later.",
  unexpectedResponse: "Z.AI returned an unexpected usage response.",
  providerErrorCode: (code: number) => `Z.AI reported error code ${code} for the usage request.`,
  invalidJson: "Z.AI returned a response that was not valid JSON.",
  unexpectedStatus: (status: number) => `Z.AI returned unexpected HTTP status ${status}.`,
} as const

/** Stable failure codes paired with each safe Z.AI failure message. */
export const ZAI_FAILURE_CODES = {
  credentialMissing: "zai-coding-plan.credential_missing",
  credentialRejected: "zai-coding-plan.credential_rejected",
  noPlan: "zai-coding-plan.no_plan",
  rateLimited: "zai-coding-plan.rate_limited",
  unavailable: "zai-coding-plan.unavailable",
  unexpectedResponse: "zai-coding-plan.unexpected_response",
  providerErrorCode: "zai-coding-plan.provider_error_code",
  invalidJson: "zai-coding-plan.invalid_json",
  unexpectedStatus: "zai-coding-plan.unexpected_status",
} as const
