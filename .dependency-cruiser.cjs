/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "core-is-framework-free",
      severity: "error",
      from: { path: "^src/core/" },
      to: {
        path: "^(src/(gui|server|providers)|src/rpc)|node_modules/(solid-js|@opencode|effect|electron)",
      },
    },
    {
      name: "gui-does-not-import-server-or-providers",
      severity: "error",
      from: { path: "^src/gui/" },
      to: { path: "^src/(server|providers)/" },
    },
    {
      name: "gui-imports-only-core-and-itself",
      severity: "error",
      from: { path: "^src/gui/" },
      to: {
        path: "^(src/(server|providers|rpc))|node_modules/(solid-js|@opencode|effect|electron)",
      },
    },
    {
      name: "gui-has-no-node-modules",
      severity: "error",
      from: { path: "^src/gui/" },
      to: { path: "node_modules/" },
    },
    {
      name: "server-does-not-import-gui",
      severity: "error",
      from: { path: "^src/server/" },
      to: { path: "^src/gui/" },
    },
    {
      name: "providers-depend-only-on-core",
      severity: "error",
      from: { path: "^src/providers/" },
      to: { path: "^(src/(gui|server)|src/rpc)" },
    },
    {
      name: "rpc-does-not-import-implementations",
      severity: "error",
      from: { path: "^src/rpc\\.ts$" },
      to: { path: "^src/(gui|server|providers)/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
  },
}
