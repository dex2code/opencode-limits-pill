/**
 * The platform configuration that distinguishes the two Moonshot adapter instances.
 *
 * Everything except these five values is shared behavior; the balance response carries no
 * currency, so the displayed currency is always the platform constant.
 */
export interface MoonshotPlatform {
  /** The exact OpenCode provider identifier this instance serves. */
  readonly providerID: string
  /** The safe display name used in every failure message. */
  readonly displayName: string
  /** The fixed balance endpoint of the platform; provider base URL overrides are ignored. */
  readonly balanceUrl: string
  /** The modal heading currency code (`USD` or `CNY`). */
  readonly currencyCode: string
  /** The amount prefix currency symbol (`$` or `¥`). */
  readonly currencySymbol: string
}

/**
 * Resolves the active Moonshot API key on every retrieval.
 */
export interface MoonshotCredentialSource {
  /**
   * Resolves the active Moonshot API key for one retrieval.
   *
   * @param signal - Cancels the lookup; implementations reject with an abort error when cancelled.
   * @returns The active API key, or undefined when no usable key is configured.
   */
  resolveApiKey(signal: AbortSignal): Promise<string | undefined>
}

/**
 * The minimal request options passed to the injected HTTP transport.
 */
export interface MoonshotFetchOptions {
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
export interface MoonshotFetchResponse {
  /** The HTTP response status code. */
  readonly status: number
  /** Parses the response body as untrusted JSON. */
  json(): Promise<unknown>
}

/**
 * The minimal fetch-shaped transport injected into the Moonshot adapter.
 *
 * It receives the platform's fixed balance URL and request options and resolves with a
 * response for any HTTP status. Transport failures reject; aborting `init.signal` should
 * reject with an abort error, and the adapter enforces the timeout even if the transport
 * ignores abort.
 */
export type MoonshotFetch = (
  url: string,
  init: MoonshotFetchOptions,
) => Promise<MoonshotFetchResponse>

/**
 * The dependencies injected into one Moonshot adapter instance at composition time.
 */
export interface MoonshotAdapterDependencies {
  /** The platform configuration fixing this instance's identity, endpoint, and currency. */
  readonly platform: MoonshotPlatform
  /** Resolves the active API key on every retrieval; the adapter never caches it. */
  readonly credentials: MoonshotCredentialSource
  /** Performs the balance HTTP request. */
  readonly fetch: MoonshotFetch
}
