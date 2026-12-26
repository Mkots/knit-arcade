import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/main.ts"],
  platform: "node",
  // The image has no node_modules, only this file.
  deps: { alwaysBundle: [/./] },
  dts: false,
});
