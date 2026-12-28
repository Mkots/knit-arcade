import { defineConfig } from "vitest/config";

/** Deployments that production no longer sees, or that repeat others. Only the workflow Nightly runs this, so no requirement depends on it. */
export default defineConfig({
  test: {
    include: ["src/campaigns/*.test.ts"],
    globalSetup: "./src/pier/image.ts",
    reporters: ["default", "json"],
    outputFile: "../../reports/campaigns/infrastructure.json",
    testTimeout: 300_000,
    hookTimeout: 600_000,
  },
});
