import {
  DEEPSEEK_FAILURE_CODES,
  DEEPSEEK_FAILURE_MESSAGES,
} from "../../src/providers/deepseek/constants.ts"
import { createDeepSeekAdapter } from "../../src/providers/deepseek/index.ts"
import {
  abortableHangingFetch,
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  invalidJsonResponse,
  jsonResponse,
  wireEntry,
} from "../helpers/deepseek.ts"
import { runAdapterContractSuite } from "./adapter-suite.ts"

const secret = "sk-contract-secret"

function adapterWith(handler: Parameters<typeof createRecordingTransport>[0]) {
  return createDeepSeekAdapter({
    credentials: createFakeCredentialSource(secret),
    fetch: createRecordingTransport(handler).fetch,
  })
}

function successAdapter() {
  return adapterWith(async () => jsonResponse(balanceResponse([wireEntry()], true)))
}

runAdapterContractSuite("DeepSeek production adapter", {
  success: successAdapter,
  failure: () =>
    adapterWith(async () => {
      throw new Error(`transport failed with ${secret}`)
    }),
  slow: () => adapterWith(async (request) => abortableHangingFetch(request.signal)),
  secret,
  reasons: [
    {
      adapter: () =>
        adapterWith(async () => jsonResponse({ is_available: true, balance_infos: [] })),
      message: DEEPSEEK_FAILURE_MESSAGES.unexpectedResponse,
      code: DEEPSEEK_FAILURE_CODES.unexpectedResponse,
    },
    {
      adapter: () => adapterWith(async () => invalidJsonResponse()),
      message: DEEPSEEK_FAILURE_MESSAGES.invalidJson,
      code: DEEPSEEK_FAILURE_CODES.invalidJson,
    },
    {
      adapter: () => adapterWith(async () => jsonResponse({ raw: "body" }, 404)),
      message: DEEPSEEK_FAILURE_MESSAGES.unexpectedStatus(404),
      code: DEEPSEEK_FAILURE_CODES.unexpectedStatus,
    },
    {
      adapter: () => adapterWith(async () => jsonResponse({ raw: "body" }, 999)),
      message: DEEPSEEK_FAILURE_MESSAGES.unexpectedResponse,
      code: DEEPSEEK_FAILURE_CODES.unexpectedResponse,
    },
  ],
})
