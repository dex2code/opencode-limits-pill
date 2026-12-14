import type { ProviderAdapter } from "../core/index.ts"

/**
 * The production adapter catalog.
 *
 * This stage ships no provider adapters. A future provider adds one module under
 * `src/providers/<provider-id>/` and one entry here; no GUI, RPC, or core changes are needed.
 */
export const productionAdapters: readonly ProviderAdapter[] = []
