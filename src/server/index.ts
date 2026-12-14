import { DEEPSEEK_PROVIDER_ID } from "../providers/deepseek/index.ts"
import { createProductionAdapters } from "../providers/index.ts"
import { MOONSHOT_AI_CN, MOONSHOT_AI_GLOBAL } from "../providers/moonshot/index.ts"
import { ZAI_CODING_PLAN_PROVIDER_ID } from "../providers/zai-coding-plan/index.ts"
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
      zaiCodingPlan: {
        credentials: {
          resolveApiKey: (signal) =>
            resolveOpenCodeApiKey(context, ZAI_CODING_PLAN_PROVIDER_ID, signal),
        },
        fetch: (url, init) => globalThis.fetch(url, init),
        clock: () => Date.now(),
      },
      moonshotAi: {
        platform: MOONSHOT_AI_GLOBAL,
        credentials: {
          resolveApiKey: (signal) =>
            resolveOpenCodeApiKey(context, MOONSHOT_AI_GLOBAL.providerID, signal),
        },
        fetch: (url, init) => globalThis.fetch(url, init),
      },
      moonshotAiCn: {
        platform: MOONSHOT_AI_CN,
        credentials: {
          resolveApiKey: (signal) =>
            resolveOpenCodeApiKey(context, MOONSHOT_AI_CN.providerID, signal),
        },
        fetch: (url, init) => globalThis.fetch(url, init),
      },
    }),
})
