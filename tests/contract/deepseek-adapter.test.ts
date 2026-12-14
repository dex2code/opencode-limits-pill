import { createDeepSeekAdapter } from "../../src/providers/deepseek/index.ts"
import {
  abortableHangingFetch,
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
  wireEntry,
} from "../helpers/deepseek.ts"
import { runAdapterContractSuite } from "./adapter-suite.ts"

const secret = "sk-contract-secret"

function successAdapter() {
  return createDeepSeekAdapter({
    credentials: createFakeCredentialSource(secret),
    fetch: createRecordingTransport(async () => jsonResponse(balanceResponse([wireEntry()], true)))
      .fetch,
  })
}

runAdapterContractSuite("DeepSeek production adapter", {
  success: successAdapter,
  failure: () =>
    createDeepSeekAdapter({
      credentials: createFakeCredentialSource(secret),
      fetch: createRecordingTransport(async () => {
        throw new Error(`transport failed with ${secret}`)
      }).fetch,
    }),
  slow: () =>
    createDeepSeekAdapter({
      credentials: createFakeCredentialSource(secret),
      fetch: createRecordingTransport(async (request) => abortableHangingFetch(request.signal))
        .fetch,
    }),
  secret,
})
