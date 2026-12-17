import {
  decodeListProvidersOutput,
  decodeProviderStatusResult,
  genericFailureResult,
  isAbortError,
  type ProviderCatalog,
  type ProviderStatusClient,
  type ProviderStatusResult,
} from "../core/index"
import { FETCH_STATUS_METHOD, LIST_PROVIDERS_METHOD } from "./ids"
import type { StatusGateway } from "./ports"

/**
 * Creates the RPC-backed `ProviderStatusClient` for the window half.
 *
 * Every response is decoded with the canonical core decoders; anything undecodable maps to
 * the generic safe failure, and no raw transport detail ever escapes (spec FR-008/FR-010,
 * contracts/status-rpc.md). A catalog failure yields an empty catalog — the pill stays
 * hidden and issues zero provider requests.
 */
export function createRpcStatusClient(gateway: StatusGateway): ProviderStatusClient {
  return {
    async listProviders(): Promise<ProviderCatalog> {
      try {
        const decoded = decodeListProvidersOutput(await gateway.call(LIST_PROVIDERS_METHOD, {}))
        return new Set(decoded === undefined ? [] : decoded.providerIDs)
      } catch {
        return new Set()
      }
    },
    async fetchStatus(input, options): Promise<ProviderStatusResult> {
      try {
        const decoded = decodeProviderStatusResult(
          await gateway.call(FETCH_STATUS_METHOD, { providerID: input.providerID }),
        )
        return decoded === undefined ? genericFailureResult() : decoded
      } catch (error) {
        if (options?.signal?.aborted === true || isAbortError(error)) throw error
        return genericFailureResult()
      }
    },
  }
}
