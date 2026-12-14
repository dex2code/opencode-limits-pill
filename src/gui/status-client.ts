import {
  decodeListProvidersOutput,
  decodeProviderStatusResult,
  genericFailureResult,
  isAbortError,
  type ProviderStatusClient,
} from "../core/index.ts"

/**
 * The narrow RPC surface this client needs. It matches `ctx.client.rpc(StatusRpc)`.
 */
export interface StatusRpcClient {
  /** Calls the `listProviders` RPC. */
  listProviders(input: unknown, options?: { readonly signal?: AbortSignal }): Promise<unknown>
  /** Calls the `fetchStatus` RPC. */
  fetchStatus(
    input: { readonly providerID: string },
    options?: { readonly signal?: AbortSignal },
  ): Promise<unknown>
}

/**
 * Creates the GUI's RPC-backed status client.
 *
 * The provider catalog is cached per RPC client, so a server restart invalidates it naturally.
 * Malformed output and transport failures become the fixed generic failure result. Aborts
 * reject so the controller can discard them.
 */
export function createRpcStatusClient(getRpc: () => StatusRpcClient): ProviderStatusClient {
  let cachedRpc: StatusRpcClient | undefined
  let cachedCatalog: ReadonlySet<string> | undefined

  return {
    async listProviders(options) {
      const rpc = getRpc()
      if (cachedRpc === rpc && cachedCatalog !== undefined) return cachedCatalog

      const signal = options?.signal
      const raw = await rpc.listProviders({}, signal === undefined ? undefined : { signal })
      const decoded = decodeListProvidersOutput(raw)
      if (decoded === undefined) throw new Error("Malformed listProviders output.")

      cachedRpc = rpc
      cachedCatalog = new Set(decoded.providerIDs)
      return cachedCatalog
    },

    async fetchStatus(input, options) {
      const signal = options?.signal
      try {
        const raw = await getRpc().fetchStatus(input, signal === undefined ? undefined : { signal })
        return decodeProviderStatusResult(raw) ?? genericFailureResult()
      } catch (error) {
        if (signal?.aborted === true || isAbortError(error)) throw error
        return genericFailureResult()
      }
    },
  }
}
