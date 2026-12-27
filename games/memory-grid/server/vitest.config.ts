import { SpecknitReporter } from "@mkots/specknit-vitest";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Whole games are played, also on a busy machine.
    testTimeout: 60_000,
    // The positions of the tests link their results to the requirement tags.
    includeTaskLocation: true,
    reporters: ["default", new SpecknitReporter({ sourceId: "memory-grid-server" })],
  },
});
