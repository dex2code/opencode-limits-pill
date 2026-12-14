import { productionAdapters } from "../providers/index.ts"
import { createServerPlugin } from "./plugin.ts"

/**
 * The production server entry. The GUI host assigns the same id to the GUI half.
 */
export default createServerPlugin({
  id: "opencode-limits-pill",
  adapters: productionAdapters,
})
