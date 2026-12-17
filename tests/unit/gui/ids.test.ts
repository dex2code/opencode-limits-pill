import { describe, expect, it } from "vitest"
import { FETCH_STATUS_METHOD, LIST_PROVIDERS_METHOD, RPC_ID } from "../../../src/gui/ids"
import { StatusRpc } from "../../../src/rpc"

describe("window-half contract literals", () => {
  it("matches the StatusRpc definition id and method names", () => {
    expect(RPC_ID).toBe(StatusRpc.id)
    expect(Object.keys(StatusRpc.methods).sort()).toEqual(
      [FETCH_STATUS_METHOD, LIST_PROVIDERS_METHOD].sort(),
    )
  })
})
