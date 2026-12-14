import type { PluginOptions } from "@opencode/plugin"
import { createServerPlugin } from "../../src/server/plugin.ts"
import { parseTestAdapterOptions, TestAdapter } from "./test-adapter.ts"

/**
 * The manual quickstart's server entry. It registers exactly one test adapter from the
 * plugin options and reuses the production GUI bundle.
 */
export default createServerPlugin({
  id: "opencode-limits-pill-fixture",
  adapters: (options: PluginOptions) => [new TestAdapter(parseTestAdapterOptions(options))],
})
