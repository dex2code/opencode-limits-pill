import { DEEPSEEK_PROVIDER_ID } from "../providers/deepseek/index.ts"
import { createProductionAdapters } from "../providers/index.ts"
import { resolveOpenCodeApiKey } from "./credentials.ts"
import { createServerPlugin } from "./plugin.ts"

/**
 * The production server entry. The GUI host assigns the same id to the GUI half.
 */
export default createServerPlugin({
  id: "opencode-limits-pill",
  adapters: (_options, context) =>
    createProductionAdapters({
      deepseek: {
        credentials: {
          resolveApiKey: (signal) => resolveOpenCodeApiKey(context, DEEPSEEK_PROVIDER_ID, signal),
        },
        fetch: (url, init) => globalThis.fetch(url, init),
      },
    }),
})
