import { SpecknitReporter } from "@mkots/specknit-vitest";
import { defineConfig } from "vitest/config";

import { createPhasesReporter } from "./src/phases-reporter.ts";
import { Schedule } from "./src/schedule.ts";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    globalSetup: "./src/pier/image.ts",
    sequence: { sequencer: Schedule },
    // Most of the time, a server waits. More of them at once compete for the disk.
    maxWorkers: 4,
    // The positions of the tests link their results to the requirement tags.
    includeTaskLocation: true,
    reporters: [
      "default",
      new SpecknitReporter({ sourceId: "infrastructure" }),
      createPhasesReporter(),
    ],
    testTimeout: 300_000,
    hookTimeout: 600_000,
  },
});
