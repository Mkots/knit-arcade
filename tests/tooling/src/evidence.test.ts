import { glob } from "node:fs/promises";
import { dirname } from "node:path";

import { expect, it } from "vitest";
import { z } from "zod";

import { read, root } from "./repository.ts";

const manifestSchema = z.object({ scripts: z.record(z.string(), z.string()).default({}) });

/** The packages that have a test script, with the `sourceId` of their configuration. */
async function findSuites(): Promise<string[]> {
  const suites: string[] = [];
  for await (const path of glob("{apps,games,packages,tests}/*/package.json", { cwd: root })) {
    const { scripts } = manifestSchema.parse(JSON.parse(await read(path)));
    if (!Object.keys(scripts).some((name) => name.startsWith("test"))) continue;
    const directory = dirname(path);
    suites.push(`${await readSourceId(directory)} in ${directory}`);
  }
  return suites.toSorted();
}

async function readSourceId(directory: string): Promise<string | undefined> {
  for await (const path of glob(`${directory}/{vitest,playwright}.config.ts`, { cwd: root })) {
    const id = /sourceId: "(.+?)"/.exec(await read(path))?.[1];
    if (id !== undefined) return id;
  }
  return undefined;
}

// [test:engineering-foundation/fr-025#1]
it("expects a report from every test suite", async () => {
  const declared = (await read("specknit.toml"))
    .matchAll(/^source = "(?<source>.+)"\nroot = "(?<directory>.+)"$/gm)
    .map(({ groups }) => `${groups?.["source"]} in ${groups?.["directory"]}`)
    .toArray();
  expect(declared.toSorted()).toEqual(await findSuites());
});
