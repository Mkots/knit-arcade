import { expect, it } from "vitest";
import { z } from "zod";

import { runTool } from "./repository.ts";

const TASKS = ["dev", "test:unit", "test:contract", "test:tooling", "test:integration", "test:e2e"];
const planSchema = z.object({
  tasks: z.array(
    z.object({ task: z.string(), resolvedTaskDefinition: z.object({ cache: z.boolean() }) }),
  ),
});

// [test:engineering-foundation/fr-024#1]
it("never takes tests and servers from the cache", async () => {
  const { output } = await runTool("turbo", ["run", ...TASKS, "--dry=json"]);
  const { tasks } = planSchema.parse(JSON.parse(output));
  for (const name of TASKS) {
    const caches = tasks
      .filter(({ task }) => task === name)
      .map(({ resolvedTaskDefinition }) => resolvedTaskDefinition.cache);
    expect(caches, name).not.toHaveLength(0);
    expect(caches, name).not.toContain(true);
  }
});
