import { Plugin } from "@opencode/plugin/gui"
import { definition } from "./definition.ts"
import { setup } from "./setup.ts"

/**
 * The GUI entry. The host assigns the plugin id from the server part.
 */
export default Plugin.define({ ...definition, setup })
