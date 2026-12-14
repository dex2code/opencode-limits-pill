import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import { normalizeRefreshSettings } from "../../../src/core/index.ts"
import { definition } from "../../../src/gui/definition.ts"

describe("settings store", () => {
  it("declares the global 180-second default", () => {
    expect(definition.stores?.settings.scope).toBe("global")
    expect(definition.stores?.settings.initial).toEqual({ refreshIntervalSeconds: 180 })
  })

  it("decodes valid stored values", () => {
    const schema = definition.stores?.settings.schema
    if (schema === undefined) throw new Error("settings store schema missing")
    const decode = Schema.decodeUnknownSync(schema)
    expect(decode({ refreshIntervalSeconds: 60 })).toEqual({ refreshIntervalSeconds: 60 })
  })

  it("keeps a valid value across a simulated reload", () => {
    let stored = definition.stores?.settings.initial ?? { refreshIntervalSeconds: 180 }
    stored = { refreshIntervalSeconds: 60 }

    const reloaded = normalizeRefreshSettings(JSON.parse(JSON.stringify(stored)) as unknown)
    expect(reloaded).toEqual({ refreshIntervalSeconds: 60 })
  })

  it("normalizes an invalid stored value to 180", () => {
    expect(normalizeRefreshSettings({ refreshIntervalSeconds: 5 })).toEqual({
      refreshIntervalSeconds: 180,
    })
    expect(normalizeRefreshSettings({ refreshIntervalSeconds: "60" })).toEqual({
      refreshIntervalSeconds: 180,
    })
  })
})
