import { existsSync } from "node:fs"
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

const root = process.cwd()
const sourceBundle = resolve(root, "dist/gui-experimental.cjs")
const outputDirectory = resolve(root, "tests/fixtures/plugin")

if (!existsSync(sourceBundle)) {
  console.error("dist/gui-experimental.cjs is missing. Run `bun run build` first.")
  process.exit(1)
}

await rm(outputDirectory, { recursive: true, force: true })
await mkdir(outputDirectory, { recursive: true })
await copyFile(sourceBundle, resolve(outputDirectory, "gui-experimental.cjs"))

const packageJSON = {
  name: "opencode-limits-pill-fixture",
  version: "0.0.0",
  private: true,
  type: "module",
  exports: {
    ".": "./server.js",
    "./gui-experimental": "./gui-experimental.cjs",
  },
  files: ["server.js", "gui-experimental.cjs"],
}

await writeFile(
  resolve(outputDirectory, "package.json"),
  `${JSON.stringify(packageJSON, null, 2)}\n`,
)
await writeFile(
  resolve(outputDirectory, "server.js"),
  'export { default } from "../fixture-server.ts"\n',
)

console.log(`Fixture package written to ${outputDirectory}`)
