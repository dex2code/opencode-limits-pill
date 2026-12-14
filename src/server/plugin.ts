import { Plugin, type PluginOptions } from "@opencode/plugin"
import type { ProviderAdapter } from "../core/index.ts"
import { ProviderRegistry } from "../core/index.ts"
import { StatusRpc } from "../rpc.ts"
import { StatusService } from "./status-service.ts"

/**
 * A fixed adapter list or a factory that reads the plugin's options and setup context.
 */
export type AdapterSource =
  | readonly ProviderAdapter[]
  | ((options: PluginOptions, context: Plugin.Context) => readonly ProviderAdapter[])

/**
 * The server composition inputs.
 */
export interface ServerPluginOptions {
  /** The server plugin id, also used by the GUI host. */
  readonly id: string
  /** The production adapters or a factory that reads plugin options. */
  readonly adapters: AdapterSource
}

/**
 * Creates the server half of the plugin.
 *
 * The setup builds one registry, registers the typed RPC handlers, and disposes the
 * registration with the plugin.
 */
export function createServerPlugin(options: ServerPluginOptions): Plugin.Plugin {
  return Plugin.define({
    id: options.id,
    async setup(ctx) {
      const adapters =
        typeof options.adapters === "function"
          ? options.adapters(ctx.options, ctx)
          : options.adapters
      const registry = new ProviderRegistry()
      for (const adapter of adapters) registry.register(adapter)

      const statusService = new StatusService(registry)
      const registration = await ctx.rpc.register(StatusRpc, {
        listProviders: async () => ({ providerIDs: [...registry.listProviderIDs()] }),
        fetchStatus: async (input, context) => {
          const providerID = readProviderID(input)
          if (providerID === undefined) {
            throw new Error("The fetchStatus input must include a providerID.")
          }
          return statusService.fetchStatus(providerID, { signal: context.signal })
        },
      })

      return () => registration.dispose()
    },
  })
}

function readProviderID(input: unknown): string | undefined {
  if (typeof input !== "object" || input === null) return undefined
  if (!("providerID" in input) || typeof input.providerID !== "string") return undefined
  return input.providerID.length > 0 ? input.providerID : undefined
}
