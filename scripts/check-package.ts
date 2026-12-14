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
  "./gui-experimental": "./dist/gui-experimental.cjs",
}

for (const [key, value] of Object.entries(expectedExports)) {
  if (packageJSON.exports[key] !== value) {
    errors.push(`exports["${key}"] must be "${value}".`)
  }
}

if (!existsSync(resolve(root, "dist/gui-experimental.cjs"))) {
  errors.push("dist/gui-experimental.cjs is missing; run `bun run build` first.")
}

const raw = execFileSync("npm", ["pack", "--dry-run", "--json"], {
  cwd: root,
  encoding: "utf8",
})
const packed = JSON.parse(raw) as { files?: { path: string }[] }[]
const paths = new Set(packed[0]?.files?.map((file) => file.path) ?? [])

for (const required of [
  "src/server/index.ts",
  "src/rpc.ts",
  "dist/gui-experimental.cjs",
  "package.json",
]) {
  if (!paths.has(required)) errors.push(`The tarball is missing ${required}.`)
}

for (const path of paths) {
  if (path.startsWith("tests/") || path.startsWith("specs/") || path.startsWith("scripts/")) {
    errors.push(`The tarball must not include ${path}.`)
  }
  if (path.startsWith(".specify/")) errors.push(`The tarball must not include ${path}.`)
  if (
    path.startsWith("src/providers/") &&
    path !== "src/providers/index.ts" &&
    path !== "src/providers/README.md"
  ) {
    errors.push(`The tarball must not include production adapter ${path}.`)
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"))
  process.exit(1)
}

console.log(`Package check passed: ${paths.size} files, no fixture or production adapters.`)
