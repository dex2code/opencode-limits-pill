import { existsSync, readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { createProductionAdapters } from "../../../src/providers/index.ts"
import { MOONSHOT_AI_CN, MOONSHOT_AI_GLOBAL } from "../../../src/providers/moonshot/index.ts"
import {
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
  wireEntry,
} from "../../helpers/deepseek.ts"
import { createMoonshotTestDependencies } from "../../helpers/moonshot.ts"
import {
  createFakeClock,
  createFakeCredentialSource as createFakeZaiCredentialSource,
  createRecordingTransport as createZaiRecordingTransport,
  liveQuotaResponse,
  jsonResponse as zaiJsonResponse,
} from "../../helpers/zai-coding-plan.ts"

const sourceRoot = resolve(process.cwd(), "src")
const packageRoot = process.cwd()

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.name.endsWith(".ts") || entry.name.endsWith(".tsx") ? [path] : []
  })
}

function productionAdapters() {
  return createProductionAdapters({
    deepseek: {
      credentials: createFakeCredentialSource(),
      fetch: createRecordingTransport(async () =>
        jsonResponse(balanceResponse([wireEntry()], true)),
      ).fetch,
    },
    zaiCodingPlan: {
      credentials: createFakeZaiCredentialSource(),
      clock: createFakeClock(),
      fetch: createZaiRecordingTransport(async () => zaiJsonResponse(liveQuotaResponse())).fetch,
    },
    moonshotAi: createMoonshotTestDependencies(MOONSHOT_AI_GLOBAL),
    moonshotAiCn: createMoonshotTestDependencies(MOONSHOT_AI_CN),
  })
}

describe("production catalog guard", () => {
  it("registers exactly the four built-in production adapters", async () => {
    const adapters = productionAdapters()
    expect(adapters.map((adapter) => adapter.providerID)).toEqual([
      "deepseek",
      "zai-coding-plan",
      "moonshotai",
      "moonshotai-cn",
    ])
    const entries = readdirSync(`${sourceRoot}/providers`, { withFileTypes: true })
      .filter((entry) => !entry.name.startsWith("."))
      .map((entry) => entry.name)
      .sort()
    expect(entries).toEqual(["README.md", "deepseek", "index.ts", "moonshot", "zai-coding-plan"])

    const deepseekPayload = await adapters[0]?.fetchStatus({ signal: new AbortController().signal })
    expect(deepseekPayload?.pillText).toBe("$110.00")
    const zaiPayload = await adapters[1]?.fetchStatus({ signal: new AbortController().signal })
    expect(zaiPayload?.pillText).toBe("5h usage: 4%")
    expect(zaiPayload?.detailTitle).toBe("GLM Coding Plan Lite")
    const moonshotPayload = await adapters[2]?.fetchStatus({ signal: new AbortController().signal })
    expect(moonshotPayload?.pillText).toBe("$49.59")
    const moonshotCnPayload = await adapters[3]?.fetchStatus({
      signal: new AbortController().signal,
    })
    expect(moonshotCnPayload?.pillText).toBe("¥49.59")
  })

  it("never imports the test fixture from production source", () => {
    const offenders = sourceFiles(sourceRoot).filter((path) => {
      const text = readFileSync(path, "utf8")
      return text.includes("tests/fixtures") || text.includes("TestAdapter")
    })
    expect(offenders).toEqual([])
  })

  it("keeps the moonshot module entry files required by the package guard", () => {
    for (const required of ["index.ts", "adapter.ts"]) {
      expect(existsSync(`${sourceRoot}/providers/moonshot/${required}`)).toBe(true)
    }
  })

  it("publishes only source and build output", () => {
    const packageJSON = JSON.parse(readFileSync(`${packageRoot}/package.json`, "utf8")) as {
      files: string[]
    }
    // No "README.md" entry: npm always ships the root README, and the unanchored
    // pattern also pulls nested README.md files into the tarball (including
    // src/gui/README.md, which pack:check forbids).
    expect(packageJSON.files).toEqual([
      "src/server",
      "src/core",
      "src/providers",
      "src/rpc.ts",
      "src/gui/manifest",
      "dist",
      "LICENSE",
    ])
  })
})
