import { cp, glob, mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { findPackages, read, root, runTool } from "./repository.ts";

interface Suite {
  readonly source: string | undefined;
  readonly directory: string;
  readonly projects: readonly string[];
}

/** The suites that the configurations of the test runners define. */
async function findSuites(): Promise<Suite[]> {
  const suites: Suite[] = [];
  for (const { directory, scripts } of await findPackages()) {
    if (!Object.keys(scripts).some((name) => name.startsWith("test"))) continue;
    suites.push(await readSuite(directory));
  }
  return suites;
}

async function readSuite(directory: string): Promise<Suite> {
  for await (const path of glob(`${directory}/{vitest,playwright}.config.ts`, { cwd: root })) {
    const content = await read(path);
    const source = /sourceId: "(.+?)"/.exec(content)?.[1];
    const projects = content.matchAll(/\{ name: "(.+?)", use: /g).map(([, name = ""]) => name);
    if (source !== undefined) return { source, directory, projects: projects.toArray() };
  }
  return { source: undefined, directory, projects: [] };
}

/** The suites that Specknit expects a report from. */
async function readDeclaredSuites(): Promise<Suite[]> {
  return (await read("specknit.toml"))
    .matchAll(/^source = "(.+)"\nroot = "(.+)"(?:\nprojects = \[(.+)\])?$/gm)
    .map(([, source, directory = "", projects = ""]) => ({
      source,
      directory,
      projects: projects
        .matchAll(/"(.+?)"/g)
        .map(([, name = ""]) => name)
        .toArray(),
    }))
    .toArray();
}

function sort(suites: readonly Suite[]): Suite[] {
  return suites.toSorted((a, b) => a.directory.localeCompare(b.directory));
}

// [test:engineering-foundation/fr-025#1]
describe("The evidence", () => {
  it("is expected from every test suite and every browser", async () => {
    expect(sort(await readDeclaredSuites())).toEqual(sort(await findSuites()));
  });

  it("gives no verdict if nothing ran", async () => {
    await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-evidence-"));
    await cp(join(root, "specknit.toml"), join(directory.path, "specknit.toml"));
    await mkdir(join(directory.path, ".specify"));
    await writeFile(join(directory.path, "README.md"), "Nothing ran here.\n");

    const { exitCode, errors } = await runTool("specknit", ["verify"], directory.path);
    expect(exitCode).not.toBe(0);
    expect(errors).toContain("no usable test results");
  });
});
