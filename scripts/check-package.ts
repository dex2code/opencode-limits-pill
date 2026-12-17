import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

const root = process.cwd()
const packageJSON = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
  exports: Record<string, string>
}
const errors: string[] = []

const expectedExports: Record<string, string> = {
  ".": "./src/server/index.ts",
  "./rpc": "./src/rpc.ts",
  "./gui-experimental": "./dist/gui/plugin.toml",
}

for (const [key, value] of Object.entries(expectedExports)) {
  if (packageJSON.exports[key] !== value) {
    errors.push(`exports["${key}"] must be "${value}".`)
  }
}

// The legacy Electron-era GUI bundle must never ship again (spec FR-002): the host loads a
// `.cjs` at `./gui-experimental` as `legacy-cjs` and logs a format warning.
if (existsSync(resolve(root, "dist/gui-experimental.cjs"))) {
  errors.push(
    "dist/gui-experimental.cjs must not exist; the Psychoscript plugin folder replaced it.",
  )
}

const manifestSource = resolve(root, "src/gui/manifest/plugin.toml")
if (!existsSync(manifestSource)) {
  errors.push("src/gui/manifest/plugin.toml is missing; it is the Psychoscript manifest source.")
} else {
  const manifest = readFileSync(manifestSource, "utf8")
  const version = manifest.match(/^version = "([^"]+)"/m)?.[1]
  const packageJSONVersion = (packageJSON as unknown as { version: string }).version
  if (version !== packageJSONVersion) {
    errors.push(
      `The manifest version (${version ?? "missing"}) must equal the package version (${packageJSONVersion}).`,
    )
  }
}

const raw = execFileSync("npm", ["pack", "--dry-run", "--json"], {
  cwd: root,
  encoding: "utf8",
})
const packed = JSON.parse(raw) as { files?: { path: string }[] }[]
const paths = new Set(packed[0]?.files?.map((file) => file.path) ?? [])

const builtInProviderPrefixes = [
  "src/providers/deepseek/",
  "src/providers/zai-coding-plan/",
  "src/providers/moonshot/",
]

for (const required of [
  "src/server/index.ts",
  "src/rpc.ts",
  "dist/gui/plugin.toml",
  "dist/gui/gui/init.js",
  "dist/gui/gui/i18n/en.js",
  "dist/gui/core/index.js",
  "package.json",
  "src/providers/deepseek/index.ts",
  "src/providers/deepseek/adapter.ts",
  "src/providers/zai-coding-plan/index.ts",
  "src/providers/zai-coding-plan/adapter.ts",
  "src/providers/moonshot/index.ts",
  "src/providers/moonshot/adapter.ts",
]) {
  if (!paths.has(required)) errors.push(`The tarball is missing ${required}.`)
}

for (const path of paths) {
  if (path.startsWith("tests/") || path.startsWith("specs/") || path.startsWith("scripts/")) {
    errors.push(`The tarball must not include ${path}.`)
  }
  if (path.startsWith(".specify/")) errors.push(`The tarball must not include ${path}.`)
  if (path === "dist/gui-experimental.cjs" || path.startsWith("dist/gui-experimental.cjs.")) {
    errors.push(`The tarball must not include the legacy GUI bundle ${path}.`)
  }
  if (path.startsWith("src/gui/") && path !== "src/gui/manifest/plugin.toml") {
    // Window-half sources are checked in for review but only the emitted dist/gui ships.
    errors.push(`The tarball must not include the window-half source ${path}.`)
  }
  const builtInProvider =
    path === "src/providers/index.ts" ||
    path === "src/providers/README.md" ||
    builtInProviderPrefixes.some((prefix) => path.startsWith(prefix))
  if (path.startsWith("src/providers/") && !builtInProvider) {
    errors.push(`The tarball must not include unexpected production adapter ${path}.`)
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"))
  process.exit(1)
}

console.log(
  `Package check passed: ${paths.size} files, built-in DeepSeek, Z.AI Coding Plan, and Moonshot adapters included, no fixture or unexpected production adapters.`,
)
