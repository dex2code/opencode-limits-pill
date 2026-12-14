import { createZaiCodingPlanAdapter } from "../../src/providers/zai-coding-plan/index.ts"
import {
  abortableHangingFetch,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
  liveQuotaResponse,
} from "../helpers/zai-coding-plan.ts"
import { runAdapterContractSuite } from "./adapter-suite.ts"

const secret = "zai-contract-secret"

function successAdapter() {
  return createZaiCodingPlanAdapter({
    credentials: createFakeCredentialSource(secret),
    clock: () => 1_000_000,
    fetch: createRecordingTransport(async () => jsonResponse(liveQuotaResponse())).fetch,
  })
}

runAdapterContractSuite("Z.AI Coding Plan production adapter", {
  success: successAdapter,
  failure: () =>
    createZaiCodingPlanAdapter({
      credentials: createFakeCredentialSource(secret),
      clock: () => 1_000_000,
      fetch: createRecordingTransport(async () => {
        throw new Error(`transport failed with ${secret}`)
      }).fetch,
    }),
  slow: () =>
    createZaiCodingPlanAdapter({
      credentials: createFakeCredentialSource(secret),
      clock: () => 1_000_000,
      fetch: createRecordingTransport(async (request) => abortableHangingFetch(request.signal))
        .fetch,
    }),
  secret,
})
