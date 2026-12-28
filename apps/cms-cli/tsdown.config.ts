import { defineConfig } from "tsdown";

/** One file that contains Node.js, for the platform that builds it. */
export default defineConfig({
  entry: ["src/main.ts"],
  platform: "node",
  dts: false,
  // A single file finds no packages next to it.
  deps: { alwaysBundle: [/.*/], onlyBundle: false },
  exe: {
    fileName: "knit-cms",
    seaConfig: {
      execArgv: ["--use-env-proxy", "--use-system-ca"],
      // `NODE_OPTIONS` of another program must not change this one.
      execArgvExtension: "none",
    },
  },
});
