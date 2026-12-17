import { rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

const root = process.cwd()
const outputDirectory = resolve(root, "tests/fixtures/plugin")

// The fixture is a self-contained Psychoscript plugin: `plugin.toml` and `gui/init.js` are
// committed sources (tests/fixtures/plugin), and this script generates only the package
// wrapper — the server entry re-export and the exports map the host resolves.
await rm(resolve(outputDirectory, "gui-experimental.cjs"), { force: true })

const packageJSON = {
  name: "opencode-limits-pill-fixture",
  version: "0.0.0",
  private: true,
  type: "module",
  exports: {
    ".": "./server.js",
    "./gui-experimental": "./gui",
  },
  files: ["server.js", "plugin.toml", "gui"],
}

await writeFile(
  resolve(outputDirectory, "package.json"),
  `${JSON.stringify(packageJSON, null, 2)}\n`,
)
await writeFile(
  resolve(outputDirectory, "server.js"),
  'export { default } from "../fixture-server.ts"\n',
)

console.log(
  `Fixture package written to ${outputDirectory} (Psychoscript: plugin.toml + gui/init.js)`,
)
