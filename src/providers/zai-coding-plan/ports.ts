/**
 * Narrow injected ports for the Z.AI Coding Plan adapter: credential source, HTTP
 * transport, clock, and the composition-time dependency bundle.
 */

/**
 * Resolves the active Z.AI Coding Plan API key on every retrieval.
 */
export interface ZaiCodingPlanCredentialSource {
  /**
   * Resolves the active API key for one retrieval.
   *
   * @param signal - Cancels the lookup; implementations reject with an abort error when cancelled.
   * @returns The active API key, or undefined when no usable key is configured.
   */
  resolveApiKey(signal: AbortSignal): Promise<string | undefined>
}

/**
 * The minimal request options passed to the injected HTTP transport.
 */
export interface ZaiCodingPlanFetchOptions {
  /** The HTTP method for the quota request. */
  readonly method: "GET"
  /** Request headers, including authorization, built for this request only. */
  readonly headers: Readonly<Record<string, string>>
  /** Cancels the in-flight request. */
  readonly signal: AbortSignal
}

/**
 * The minimal response surface needed from the injected HTTP transport.
 */
export interface ZaiCodingPlanFetchResponse {
  /** The HTTP response status code. */
  readonly status: number
  /** Parses the response body as untrusted JSON. */
  json(): Promise<unknown>
}

/**
 * The minimal fetch-shaped transport injected into the Z.AI Coding Plan adapter.
 *
 * It receives the fixed quota URL and request options and resolves with a response for
 * any HTTP status. Transport failures reject; aborting `init.signal` should reject with
 * an abort error, and the adapter enforces the timeout even if the transport ignores abort.
 */
export type ZaiCodingPlanFetch = (
  url: string,
  init: ZaiCodingPlanFetchOptions,
) => Promise<ZaiCodingPlanFetchResponse>

/**
 * Reads the current epoch time in milliseconds once per retrieval. Relative reset
 * countdowns are computed against this value, so tests can freeze time.
 */
export type ZaiCodingPlanClock = () => number

/**
 * The dependencies injected into the Z.AI Coding Plan adapter at composition time.
 */
export interface ZaiCodingPlanAdapterDependencies {
  /** Resolves the active API key on every retrieval; the adapter never caches it. */
  readonly credentials: ZaiCodingPlanCredentialSource
  /** Performs the quota HTTP request. */
  readonly fetch: ZaiCodingPlanFetch
  /** Reads the retrieval moment used for relative reset countdowns. */
  readonly clock: ZaiCodingPlanClock
}
