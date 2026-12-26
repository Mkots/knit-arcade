import { glob } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

import { read, root } from "./repository.ts";

const permissionsSchema = z.record(z.string(), z.enum(["read", "write"]));
const concurrencySchema = z.object({
  group: z.string(),
  "cancel-in-progress": z.union([z.boolean(), z.string()]),
});
const jobSchema = z.object({
  needs: z.union([z.string(), z.array(z.string())]).optional(),
  permissions: permissionsSchema.optional(),
  concurrency: concurrencySchema.optional(),
  environment: z.union([z.string(), z.object({ name: z.string() })]).optional(),
  steps: z.array(z.object({ uses: z.string().optional(), run: z.string().optional() })),
});
const workflowSchema = z.object({
  on: z.record(z.string(), z.unknown()),
  permissions: permissionsSchema,
  concurrency: concurrencySchema.optional(),
  jobs: z.record(z.string(), jobSchema),
});

const DIRECTORY = ".github/workflows";
const readWorkflow = async (name: string) =>
  workflowSchema.parse(parse(await read(`${DIRECTORY}/${name}`)));

describe("The workflows", () => {
  // [test:production-infrastructure/fr-026#2]
  it("change production one after the other, wherever they were started", async () => {
    const release = await readWorkflow("release.yml");
    const operations = await readWorkflow("operations.yml");
    const waiting = { group: "production", "cancel-in-progress": false };
    // The operations that only read may run at any time.
    expect(operations.concurrency).toEqual({
      ...waiting,
      group: `\${{ contains(fromJSON('["status", "smoke"]'), inputs.operation) && 'reading' || 'production' }}`,
    });
    expect(release.jobs["deploy"]?.concurrency).toEqual(waiting);

    // No other job gets the token that such a change needs.
    const names = await Array.fromAsync(glob("*.yml", { cwd: `${root}${DIRECTORY}` }));
    expect(names.toSorted()).toEqual(["ci.yml", "operations.yml", "release.yml"]);
    for (const name of names) {
      const { jobs } = await readWorkflow(name);
      const inProduction = Object.keys(jobs).filter((job) => jobs[job]?.environment !== undefined);
      const expected = { "operations.yml": ["run"], "release.yml": ["deploy"] };
      expect(inProduction, name).toEqual(
        Object.entries(expected).find(([file]) => file === name)?.[1] ?? [],
      );
    }
  });

  // [test:production-infrastructure/fr-038#1]
  it("check a proposed change without a secret, and with the right to read only", async () => {
    const content = await read(`${DIRECTORY}/ci.yml`);
    expect(content).not.toMatch(/\$\{\{[^}]*\bsecrets\b|secrets: inherit|continue-on-error/);
    const { on, permissions, jobs } = await readWorkflow("ci.yml");
    expect(Object.keys(on).toSorted()).toEqual(["pull_request", "push"]);
    expect(permissions).toEqual({ contents: "read" });
    expect(Object.values(jobs).filter((job) => job.permissions !== undefined)).toEqual([]);
    const commands = Object.values(jobs).flatMap(({ steps }) => steps.map(({ run }) => run));
    expect(commands).toContain("pnpm infra:validate");
    expect(commands).toContain("pnpm exec turbo run ${{ matrix.tasks }} --continue");
    expect(content).toContain("tasks: test:infrastructure");
  });

  it("build images only for a published release", async () => {
    const { on, jobs } = await readWorkflow("release.yml");
    expect(on).toEqual({ release: { types: ["published"] } });
    expect(jobs["build"]?.needs).toBe("plan");
    expect(jobs["build"]?.permissions).toEqual({ contents: "read", packages: "write" });
    const operations = await readWorkflow("operations.yml");
    expect(Object.keys(operations.on)).toEqual(["workflow_dispatch"]);
    expect(await read(`${DIRECTORY}/operations.yml`)).not.toContain("packages:");
  });

  it("never put a value into a script, and pin every action", async () => {
    for await (const path of glob(".github/**/*.yml", { cwd: root })) {
      const content = await read(path);
      for (const [, action = ""] of content.matchAll(/uses: (\S+)/g)) {
        expect(action, path).toMatch(/^(\.\/|[\w./-]+@[\da-f]{40}$)/);
      }
      if (!path.includes("workflows/")) continue;
      const { jobs } = workflowSchema.parse(parse(content));
      const scripts = Object.values(jobs).flatMap(({ steps }) => steps.map(({ run = "" }) => run));
      // The matrix only has values of the workflow itself.
      const unsafe = scripts.filter((script) => /\$\{\{(?! matrix\.tasks )/.test(script));
      expect(unsafe, path).toEqual([]);
    }
  });
});
