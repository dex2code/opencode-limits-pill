import {
  ZAI_FAILURE_CODES,
  ZAI_FAILURE_MESSAGES,
} from "../../src/providers/zai-coding-plan/constants.ts"
import { createZaiCodingPlanAdapter } from "../../src/providers/zai-coding-plan/index.ts"
import {
  abortableHangingFetch,
  createFakeCredentialSource,
  createRecordingTransport,
  invalidJsonResponse,
  jsonResponse,
  liveQuotaResponse,
  quotaEnvelope,
  quotaFailureEnvelope,
  weeklyEntry,
} from "../helpers/zai-coding-plan.ts"
import { runAdapterContractSuite } from "./adapter-suite.ts"

const secret = "zai-contract-secret"

function adapterWith(handler: Parameters<typeof createRecordingTransport>[0]) {
  return createZaiCodingPlanAdapter({
    credentials: createFakeCredentialSource(secret),
    clock: () => 1_000_000,
    fetch: createRecordingTransport(handler).fetch,
  })
}

function successAdapter() {
  return adapterWith(async () => jsonResponse(liveQuotaResponse()))
}

runAdapterContractSuite("Z.AI Coding Plan production adapter", {
  success: successAdapter,
  failure: () =>
    adapterWith(async () => {
      throw new Error(`transport failed with ${secret}`)
    }),
  slow: () => adapterWith(async (request) => abortableHangingFetch(request.signal)),
  secret,
  reasons: [
    {
      adapter: () => adapterWith(async () => jsonResponse(quotaFailureEnvelope(1234))),
      message: ZAI_FAILURE_MESSAGES.providerErrorCode(1234),
      code: ZAI_FAILURE_CODES.providerErrorCode,
    },
    {
      adapter: () =>
        adapterWith(async () => jsonResponse(quotaEnvelope({ limits: [weeklyEntry()] }))),
      message: ZAI_FAILURE_MESSAGES.unexpectedResponse,
      code: ZAI_FAILURE_CODES.unexpectedResponse,
    },
    {
      adapter: () => adapterWith(async () => invalidJsonResponse()),
      message: ZAI_FAILURE_MESSAGES.invalidJson,
      code: ZAI_FAILURE_CODES.invalidJson,
    },
    {
      adapter: () => adapterWith(async () => jsonResponse({ raw: "body" }, 302)),
      message: ZAI_FAILURE_MESSAGES.unexpectedStatus(302),
      code: ZAI_FAILURE_CODES.unexpectedStatus,
    },
    {
      adapter: () => adapterWith(async () => jsonResponse({ raw: "body" }, 999)),
      message: ZAI_FAILURE_MESSAGES.unexpectedResponse,
      code: ZAI_FAILURE_CODES.unexpectedResponse,
    },
  ],
})
