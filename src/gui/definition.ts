import { Plugin, Store } from "@opencode/plugin/gui"
import { Schema } from "effect"
import { en } from "./i18n/en.ts"

/**
 * The GUI declarations, read by the host before setup runs.
 *
 * The global store loads before setup, so `ctx.stores.settings.value` is never undefined.
 */
export const definition = Plugin.define({
  stores: {
    settings: Store.global(Schema.Struct({ refreshIntervalSeconds: Schema.Number }), {
      refreshIntervalSeconds: 180,
    }),
  },
  i18n: { en },
})
