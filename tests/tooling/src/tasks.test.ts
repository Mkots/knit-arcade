import { expect, it } from "vitest";
import { z } from "zod";

import { findPackages, runTool } from "./repository.ts";

const planSchema = z.object({
  tasks: z.array(
    z.object({ task: z.string(), resolvedTaskDefinition: z.object({ cache: z.boolean() }) }),
  ),
});

// [test:engineering-foundation/fr-024#1]
it("never takes tests and servers from the cache", async () => {
  const scripts = (await findPackages()).flatMap((found) => Object.keys(found.scripts));
  const names = new Set(scripts.filter((name) => name === "dev" || name.startsWith("test")));
  expect(names.size).toBeGreaterThan(1);
  const { output } = await runTool("turbo", ["run", ...names, "--dry=json"]);
  const { tasks } = planSchema.parse(JSON.parse(output));
  for (const name of names) {
    const caches = tasks
      .filter(({ task }) => task === name)
      .map(({ resolvedTaskDefinition }) => resolvedTaskDefinition.cache);
    expect(caches, name).not.toHaveLength(0);
    expect(caches, name).not.toContain(true);
  }
});
