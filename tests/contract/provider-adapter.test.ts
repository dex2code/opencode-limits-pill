import { TestAdapter } from "../fixtures/test-adapter.ts"
import { runAdapterContractSuite } from "./adapter-suite.ts"

runAdapterContractSuite("test fixture adapter", {
  success: () => new TestAdapter({ mode: "success", secret: "super-secret" }),
  failure: () =>
    new TestAdapter({
      mode: "fail",
      errorMessage: "Simulated provider failure",
      secret: "super-secret",
    }),
  slow: () => new TestAdapter({ mode: "slow", slowMs: 1_000 }),
  secret: "super-secret",
  reasons: [
    {
      adapter: () =>
        new TestAdapter({
          mode: "fail",
          errorMessage: "Simulated provider failure",
          secret: "super-secret",
        }),
      message: "Simulated provider failure",
      code: "fixture.failure",
    },
  ],
})
