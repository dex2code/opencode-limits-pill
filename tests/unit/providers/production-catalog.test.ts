import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { productionAdapters } from "../../../src/providers/index.ts"

const sourceRoot = resolve(process.cwd(), "src")
const packageRoot = process.cwd()

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.name.endsWith(".ts") || entry.name.endsWith(".tsx") ? [path] : []
  })
}

describe("production catalog guard", () => {
  it("contains no concrete production adapter", () => {
    expect(productionAdapters).toEqual([])
    const entries = readdirSync(`${sourceRoot}/providers`, { withFileTypes: true })
      .filter((entry) => !entry.name.startsWith("."))
      .map((entry) => entry.name)
      .sort()
    expect(entries).toEqual(["README.md", "index.ts"])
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
