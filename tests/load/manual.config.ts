import { defineConfig } from "vitest/config";

/** Kills the Game Server under load and waits for the real leases. Only the workflow Nightly runs this, so no requirement depends on it. */
export default defineConfig({
  test: {
    include: ["src/campaigns/*.test.ts"],
    // Several files start the same applications on the same ports.
    fileParallelism: false,
    reporters: ["default", "json"],
    outputFile: "../../reports/campaigns/load.json",
  },
});
