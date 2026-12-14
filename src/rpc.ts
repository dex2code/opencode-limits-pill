import { Rpc } from "@opencode/plugin/rpc"
import type { ProviderStatusResult } from "./core/index.ts"

export type { ErrorDetail, ProviderStatusResult } from "./core/index.ts"

/**
 * The typed RPC contract shared by the server and GUI parts.
 *
 * The JSON Schema output is `unknown` in TypeScript; callers decode it with the canonical
 * `ProviderStatusResult` decoder from `src/core`.
 */
export const StatusRpc = Rpc.define({
  id: "opencode-limits-pill",
  methods: {
    listProviders: {
      input: { type: "object", additionalProperties: false },
      output: {
        type: "object",
        properties: {
          providerIDs: { type: "array", items: { type: "string" } },
        },
        required: ["providerIDs"],
        additionalProperties: false,
      },
    },
    fetchStatus: {
      input: {
        type: "object",
        properties: { providerID: { type: "string", minLength: 1 } },
        required: ["providerID"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["loaded", "failed", "unsupported"] },
          pillText: { type: "string", minLength: 1 },
          detailText: { type: "string", minLength: 1 },
          detailTitle: { type: "string", minLength: 1 },
          error: {
            type: "object",
            properties: {
              message: { type: "string", minLength: 1 },
              code: { type: "string" },
            },
            required: ["message"],
            additionalProperties: false,
          },
        },
        required: ["status"],
        additionalProperties: false,
      },
    },
  },
  events: {},
} as const)

/**
 * The `listProviders` output shape.
 */
export interface ListProvidersOutput {
  readonly providerIDs: readonly string[]
}

/**
 * The `fetchStatus` output shape.
 */
export type FetchStatusOutput = ProviderStatusResult
