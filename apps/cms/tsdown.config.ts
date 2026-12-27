import { defineConfig } from "tsdown";

/** The commands of the operator. The server itself is built by Vite. */
export default defineConfig({
  entry: ["src/migrate.ts", "src/create-administrator.ts", "src/migrations/*.ts"],
  outDir: "dist/commands",
  platform: "node",
  // Payload reads the migrations as files, and only knows this extension.
  fixedExtension: false,
  // Internal packages are TypeScript sources, so they become part of the bundle.
  deps: { alwaysBundle: [/^@knit-arcade\//] },
  dts: false,
});
