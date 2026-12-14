import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { createProductionAdapters } from "../../../src/providers/index.ts"
import {
  balanceResponse,
  createFakeCredentialSource,
  createRecordingTransport,
  jsonResponse,
  wireEntry,
} from "../../helpers/deepseek.ts"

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
  })
}

describe("production catalog guard", () => {
  it("registers only the built-in DeepSeek adapter", async () => {
    const adapters = productionAdapters()
    expect(adapters.map((adapter) => adapter.providerID)).toEqual(["deepseek"])
    const entries = readdirSync(`${sourceRoot}/providers`, { withFileTypes: true })
      .filter((entry) => !entry.name.startsWith("."))
      .map((entry) => entry.name)
      .sort()
    expect(entries).toEqual(["README.md", "deepseek", "index.ts"])

    const payload = await adapters[0]?.fetchStatus({ signal: new AbortController().signal })
    expect(payload?.pillText).toBe("$110.00")
  })

  it("never imports the test fixture from production source", () => {
    const offenders = sourceFiles(sourceRoot).filter((path) => {
      const text = readFileSync(path, "utf8")
      return text.includes("tests/fixtures") || text.includes("TestAdapter")
    })
    expect(offenders).toEqual([])
  })

  it("publishes only source and build output", () => {
    const packageJSON = JSON.parse(readFileSync(`${packageRoot}/package.json`, "utf8")) as {
      files: string[]
    }
    expect(packageJSON.files).toEqual(["src", "dist", "README.md", "LICENSE"])
  })
})
