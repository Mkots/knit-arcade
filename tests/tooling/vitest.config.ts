import { SpecknitReporter } from "@mkots/specknit-vitest";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // The positions of the tests link their results to the requirement tags.
    includeTaskLocation: true,
    reporters: ["default", new SpecknitReporter({ sourceId: "tooling" })],
    testTimeout: 60_000,
  },
});
