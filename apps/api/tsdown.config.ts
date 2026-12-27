import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/main.ts", "src/migrate.ts", "src/import-games.ts", "src/rebuild-statistics.ts"],
  platform: "node",
  // Internal packages are TypeScript sources, so they become part of the bundle.
  deps: { alwaysBundle: [/^@knit-arcade\//] },
  dts: false,
});
