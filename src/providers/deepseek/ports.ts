/**
 * Resolves the active DeepSeek API key on every retrieval.
 */
export interface DeepSeekCredentialSource {
  /**
   * Resolves the active DeepSeek API key for one retrieval.
   *
   * @param signal - Cancels the lookup; implementations reject with an abort error when cancelled.
   * @returns The active API key, or undefined when no usable key is configured.
   */
  resolveApiKey(signal: AbortSignal): Promise<string | undefined>
}

/**
 * The minimal request options passed to the injected HTTP transport.
 */
export interface DeepSeekFetchOptions {
  /** The HTTP method for the balance request. */
  readonly method: "GET"
  /** Request headers, including authorization, built for this request only. */
  readonly headers: Readonly<Record<string, string>>
  /** Cancels the in-flight request. */
  readonly signal: AbortSignal
}

/**
 * The minimal response surface needed from the injected HTTP transport.
 */
export interface DeepSeekFetchResponse {
  /** The HTTP response status code. */
  readonly status: number
  /** Parses the response body as untrusted JSON. */
  json(): Promise<unknown>
}

/**
 * The minimal fetch-shaped transport injected into the DeepSeek adapter.
 *
 * It receives the fixed balance URL and request options and resolves with a response for
 * any HTTP status. Transport failures reject; aborting `init.signal` should reject with an
 * abort error, and the adapter enforces the timeout even if the transport ignores abort.
 */
export type DeepSeekFetch = (
  url: string,
  init: DeepSeekFetchOptions,
) => Promise<DeepSeekFetchResponse>

/**
 * The dependencies injected into the DeepSeek adapter at composition time.
 */
export interface DeepSeekAdapterDependencies {
  /** Resolves the active API key on every retrieval; the adapter never caches it. */
  readonly credentials: DeepSeekCredentialSource
  /** Performs the balance HTTP request. */
  readonly fetch: DeepSeekFetch
}
