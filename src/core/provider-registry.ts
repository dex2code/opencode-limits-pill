import { assertProviderAdapter, type ProviderAdapter } from "./provider-adapter.ts"

/**
 * The provider IDs the GUI may show a pill for.
 */
export type ProviderCatalog = ReadonlySet<string>

/**
 * Thrown when a second adapter is registered for an existing provider ID.
 */
export class DuplicateProviderAdapterError extends Error {
  constructor(providerID: string) {
    super(`A provider adapter is already registered for "${providerID}".`)
    this.name = "DuplicateProviderAdapterError"
  }
}

/**
 * A duplicate-safe map of provider ID to adapter.
 *
 * The first adapter for an ID stays authoritative. Unknown IDs stay absent.
 */
export class ProviderRegistry {
  readonly #adapters = new Map<string, ProviderAdapter>()

  /**
   * Registers one adapter or throws when the provider ID is already taken.
   */
  register(adapter: ProviderAdapter): void {
    assertProviderAdapter(adapter)
    if (this.#adapters.has(adapter.providerID)) {
      throw new DuplicateProviderAdapterError(adapter.providerID)
    }
    this.#adapters.set(adapter.providerID, adapter)
  }

  /**
   * Looks up an adapter without creating one for unknown providers.
   */
  get(providerID: string): ProviderAdapter | undefined {
    return this.#adapters.get(providerID)
  }

  /**
   * Lists registered provider IDs in registration order.
   */
  listProviderIDs(): readonly string[] {
    return [...this.#adapters.keys()]
  }

  /**
   * Returns a snapshot suitable for the GUI catalog.
   */
  catalog(): ProviderCatalog {
    return new Set(this.#adapters.keys())
  }

  /**
   * The number of registered adapters.
   */
  get size(): number {
    return this.#adapters.size
  }
}
