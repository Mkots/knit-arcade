import { defineConfig } from "tsdown";

// The tag of a release starts with a `v`, and its version does not.
const version = process.env["KNIT_CMS_VERSION"]?.replace(/^v/, "") || "0.0.0-dev";

/** One file that contains Node.js, for the platform that builds it. */
export default defineConfig({
  entry: ["src/main.ts"],
  platform: "node",
  dts: false,
  // The version belongs to the file. Whoever starts it cannot change it.
  define: { "process.env.KNIT_CMS_VERSION": JSON.stringify(version) },
  // A single file finds no packages next to it.
  deps: { alwaysBundle: [/.*/], onlyBundle: false },
  // [impl:cms-cli/fr-016#1]
  exe: {
    fileName: "knit-cms",
    outDir: "dist",
    seaConfig: {
      execArgv: ["--use-env-proxy", "--use-system-ca"],
      // `NODE_OPTIONS` of another program must not change this one.
      execArgvExtension: "none",
    },
  },
});
