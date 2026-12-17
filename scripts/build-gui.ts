#!/usr/bin/env bun
/**
 * Emits the Psychoscript window half to dist/gui:
 * - type-checks src/gui + src/core with tsconfig.gui.json (noEmit),
 * - emits plain CommonJS JavaScript with rootDir=src (dist/gui/gui/** + dist/gui/core/**),
 * - copies the plugin manifest to dist/gui/plugin.toml.
 *
 * The emitted tree IS the plugin folder resolved by the host through the
 * `./gui-experimental` export (see contracts/plugin-manifest.md).
 *
 * Emit target is ES2021 (tsconfig.gui.json): the Psychoscript VM's parser rejects
 * private class members (`#name`) with
 * "SyntaxError: Private class members (#name) are not supported", so tsc must lower
 * them to WeakMaps; `?.` / `??` parse fine and stay as-is.
 */
import { spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const outDir = join(root, "dist", "gui")
const manifestSource = join(root, "src", "gui", "manifest", "plugin.toml")
const manifestTarget = join(outDir, "plugin.toml")

function run(args: string[]): void {
  const result = spawnSync("bunx", ["tsc", ...args], { cwd: root, stdio: "inherit" })
  if (result.status !== 0) {
    throw new Error(`tsc ${args.join(" ")} failed with status ${result.status}`)
  }
}

// Type-check pass (tsconfig.gui.json has noEmit: true).
run(["-p", "tsconfig.gui.json"])

// Emit pass: plain CommonJS JavaScript under dist/gui (rootDir src keeps
// gui/ and core/ side by side so relative requires stay inside the plugin folder).
run([
  "-p",
  "tsconfig.gui.json",
  "--noEmit",
  "false",
  "--outDir",
  "dist/gui",
  "--declaration",
  "false",
  "--declarationMap",
  "false",
  "--sourceMap",
  "false",
])

rmSync(join(outDir, "manifest"), { recursive: true, force: true })
if (!existsSync(manifestSource)) {
  throw new Error(`Missing manifest: ${manifestSource}`)
}
mkdirSync(outDir, { recursive: true })
cpSync(manifestSource, manifestTarget)

if (!existsSync(join(outDir, "gui", "init.js"))) {
  throw new Error("Emit did not produce dist/gui/gui/init.js (window-half entry)")
}
if (!existsSync(join(outDir, "core", "index.js"))) {
  throw new Error("Emit did not produce dist/gui/core/index.js (reused core modules)")
}
if (!existsSync(manifestTarget)) {
  throw new Error("Manifest was not copied to dist/gui/plugin.toml")
}
console.log("dist/gui: Psychoscript window half emitted (gui/, core/, plugin.toml)")
