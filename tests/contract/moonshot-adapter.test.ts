import {
  MOONSHOT_FAILURE_CODE_SUFFIXES,
  MOONSHOT_FAILURE_MESSAGES,
} from "../../src/providers/moonshot/constants.ts"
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
  invalidJsonResponse,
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

function reasonAdapter(
  platform: MoonshotPlatform,
  handler: Parameters<typeof createRecordingTransport>[0],
) {
  return createMoonshotBalanceAdapter(platform, {
    platform,
    credentials: createFakeCredentialSource(secret),
    fetch: createRecordingTransport(handler).fetch,
  })
}

function reasonPair(platform: MoonshotPlatform, code: number) {
  return {
    adapter: () => reasonAdapter(platform, async () => jsonResponse(balanceResponse({}, { code }))),
    message: MOONSHOT_FAILURE_MESSAGES.providerErrorCode(platform.displayName, code),
    code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES.providerErrorCode}`,
  }
}

function structuralPair(platform: MoonshotPlatform) {
  return {
    adapter: () => reasonAdapter(platform, async () => jsonResponse({ code: 0, data: {} })),
    message: MOONSHOT_FAILURE_MESSAGES.unexpectedResponse(platform.displayName),
    code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES.unexpectedResponse}`,
  }
}

function invalidJsonPair(platform: MoonshotPlatform) {
  return {
    adapter: () => reasonAdapter(platform, async () => invalidJsonResponse()),
    message: MOONSHOT_FAILURE_MESSAGES.invalidJson(platform.displayName),
    code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES.invalidJson}`,
  }
}

function statusPair(platform: MoonshotPlatform, status: number) {
  return {
    adapter: () => reasonAdapter(platform, async () => jsonResponse({ raw: "x" }, status)),
    message: MOONSHOT_FAILURE_MESSAGES.unexpectedStatus(platform.displayName, status),
    code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES.unexpectedStatus}`,
  }
}

function outOfRangeStatusPair(platform: MoonshotPlatform, status: number) {
  return {
    adapter: () => reasonAdapter(platform, async () => jsonResponse({ raw: "x" }, status)),
    message: MOONSHOT_FAILURE_MESSAGES.unexpectedResponse(platform.displayName),
    code: `${platform.providerID}.${MOONSHOT_FAILURE_CODE_SUFFIXES.unexpectedResponse}`,
  }
}

runAdapterContractSuite("Moonshot global production adapter", {
  success: () => makeAdapter(MOONSHOT_AI_GLOBAL, "success"),
  failure: () => makeAdapter(MOONSHOT_AI_GLOBAL, "failure"),
  slow: () => makeAdapter(MOONSHOT_AI_GLOBAL, "slow"),
  secret,
  reasons: [
    reasonPair(MOONSHOT_AI_GLOBAL, 7),
    structuralPair(MOONSHOT_AI_GLOBAL),
    invalidJsonPair(MOONSHOT_AI_GLOBAL),
    statusPair(MOONSHOT_AI_GLOBAL, 302),
    outOfRangeStatusPair(MOONSHOT_AI_GLOBAL, 999),
  ],
})

runAdapterContractSuite("Moonshot China production adapter", {
  success: () => makeAdapter(MOONSHOT_AI_CN, "success"),
  failure: () => makeAdapter(MOONSHOT_AI_CN, "failure"),
  slow: () => makeAdapter(MOONSHOT_AI_CN, "slow"),
  secret,
  reasons: [
    reasonPair(MOONSHOT_AI_CN, 7),
    structuralPair(MOONSHOT_AI_CN),
    invalidJsonPair(MOONSHOT_AI_CN),
    statusPair(MOONSHOT_AI_CN, 302),
    outOfRangeStatusPair(MOONSHOT_AI_CN, 999),
  ],
})
