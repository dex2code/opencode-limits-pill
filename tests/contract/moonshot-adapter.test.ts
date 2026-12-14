import {
  createMoonshotBalanceAdapter,
  MOONSHOT_AI_CN,
  MOONSHOT_AI_GLOBAL,
  type MoonshotPlatform,
} from "../../src/providers/moonshot/index.ts"
import {
  abortableHangingFetch,
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
} from "../helpers/moonshot.ts"
import { runAdapterContractSuite } from "./adapter-suite.ts"

const secret = "sk-contract-secret"

function makeAdapter(platform: MoonshotPlatform, handler: "success" | "failure" | "slow") {
  const handlers = {
    success: async () => jsonResponse(balanceResponse()),
    failure: async () => {
      throw new Error(`transport failed with ${secret}`)
    },
    slow: async (request: { readonly signal: AbortSignal }) =>
      abortableHangingFetch(request.signal),
  } as const
  return createMoonshotBalanceAdapter(platform, {
    platform,
    credentials: createFakeCredentialSource(secret),
    fetch: createRecordingTransport(handlers[handler]).fetch,
  })
}

runAdapterContractSuite("Moonshot global production adapter", {
  success: () => makeAdapter(MOONSHOT_AI_GLOBAL, "success"),
  failure: () => makeAdapter(MOONSHOT_AI_GLOBAL, "failure"),
  slow: () => makeAdapter(MOONSHOT_AI_GLOBAL, "slow"),
  secret,
})

runAdapterContractSuite("Moonshot China production adapter", {
  success: () => makeAdapter(MOONSHOT_AI_CN, "success"),
  failure: () => makeAdapter(MOONSHOT_AI_CN, "failure"),
  slow: () => makeAdapter(MOONSHOT_AI_CN, "slow"),
  secret,
})
