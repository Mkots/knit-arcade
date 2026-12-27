import { SpecknitReporter } from "@mkots/specknit-vitest";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // The positions of the tests link their results to the requirement tags.
    includeTaskLocation: true,
    // A test of the shared ones plays many whole games, and a busy machine needs long for that.
    testTimeout: 120_000,
    reporters: ["default", new SpecknitReporter({ sourceId: "meteor-rush-server" })],
  },
});
