import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { glob, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

import { findPackages, read, root } from "./repository.ts";

const permissionsSchema = z.record(z.string(), z.enum(["read", "write"]));
const concurrencySchema = z.object({
  group: z.string(),
  "cancel-in-progress": z.union([z.boolean(), z.string()]),
});
const stepSchema = z.object({
  uses: z.string().optional(),
  run: z.string().optional(),
  if: z.string().optional(),
  with: z.record(z.string(), z.unknown()).optional(),
});
const jobSchema = z.object({
  needs: z.union([z.string(), z.array(z.string())]).optional(),
  permissions: permissionsSchema.optional(),
  concurrency: concurrencySchema.optional(),
  environment: z.union([z.string(), z.object({ name: z.string() })]).optional(),
  if: z.string().optional(),
  strategy: z
    .object({
      matrix: z.object({
        include: z
          .array(
            z.object({
              name: z.string(),
              tasks: z.string().default("test:e2e"),
              shard: z.string().optional(),
              part: z.string().optional(),
            }),
          )
          .optional(),
      }),
    })
    .optional(),
  steps: z.array(stepSchema),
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
    expect(names.toSorted()).toEqual(["ci.yml", "nightly.yml", "operations.yml", "release.yml"]);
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
    const rights = Object.values(jobs).flatMap((job) => Object.values(job.permissions ?? {}));
    expect(new Set(rights)).toEqual(new Set(["read"]));
    const commands = Object.values(jobs).flatMap(({ steps }) => steps.map(({ run = "" }) => run));
    expect(commands).toContainEqual(expect.stringMatching(/turbo run .*\binfra:validate\b/s));
    expect(commands).toContain("pnpm exec turbo run --continue ${{ matrix.tasks }}");
    expect(content).toContain("tasks: test:infrastructure");
  });

  it("run what takes long at night and on demand, without a secret and with the right to read only", async () => {
    const content = await read(`${DIRECTORY}/nightly.yml`);
    expect(content).not.toMatch(/\bsecrets\b|continue-on-error|environment:/);
    const { on, permissions, jobs } = await readWorkflow("nightly.yml");
    expect(on).toEqual({ schedule: [{ cron: "17 2 * * *" }], workflow_dispatch: null });
    expect(permissions).toEqual({ contents: "read" });
    expect(Object.values(jobs).filter((job) => job.permissions !== undefined)).toEqual([]);

    const scripts = Object.keys(
      z
        .object({ scripts: z.record(z.string(), z.string()) })
        .parse(JSON.parse(await read("package.json"))).scripts,
    );
    const tasksOf = (id: string) =>
      (jobs[id]?.strategy?.matrix.include ?? []).flatMap(({ tasks }) => tasks.split(" "));
    const tasks = [...tasksOf("quality"), ...tasksOf("suites")];
    expect(tasks.filter((task) => !scripts.includes(task))).toEqual([]);
    const parts = (jobs["quality"]?.strategy?.matrix.include ?? []).filter(({ tasks: own }) =>
      own.split(" ").includes("quality:properties"),
    );
    // A missing part would leave properties that nobody checks with many cases.
    expect(parts.map(({ part }) => part)).toEqual(
      parts.map((_, index) => `${index + 1}/${parts.length}`),
    );
    // The properties run with the unit and the integration tests.
    const suites = (await findPackages())
      .flatMap(({ scripts: own }) => Object.keys(own))
      .filter((name) => name.startsWith("test:"));
    expect([...new Set([...tasks, "test:unit", "test:integration"])]).toEqual(
      expect.arrayContaining(suites),
    );
    const steps = jobs["quality"]?.steps ?? [];
    expect(steps.at(-1)).toMatchObject({
      if: "${{ !cancelled() }}",
      with: { path: "reports/quality/" },
    });
    expect(jobs["evidence"]?.steps.at(-1)?.with).toMatchObject({ name: "quality" });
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

describe("The checks of a pull request", () => {
  const VERDICT = "specification";

  // [test:fast-verification/fr-001-parts#1]
  it("run every suite, and all parts of a divided one", async () => {
    const { jobs } = await readWorkflow("ci.yml");
    // The job with the browser has no other tasks, so its entries do not name them.
    const entries = ["test", "e2e"].flatMap((id) => jobs[id]?.strategy?.matrix.include ?? []);
    const divided = entries.filter(({ shard }) => shard !== undefined);
    const parts = Map.groupBy(divided, ({ tasks }) => tasks);
    expect([...parts.keys()]).toEqual(["test:infrastructure", "test:integration", "test:e2e"]);
    for (const part of parts.values()) {
      expect(part.map(({ shard }) => shard)).toEqual(
        part.map((_, index) => `${index + 1}/${part.length}`),
      );
    }
    const suites = new Set(
      (await findPackages())
        .flatMap(({ scripts }) => Object.keys(scripts))
        .filter((name) => name.startsWith("test:")),
    );
    const whole = entries.filter(({ shard }) => shard === undefined);
    const started = [...parts.keys(), ...whole.flatMap(({ tasks }) => tasks.split(" "))];
    expect(started.toSorted()).toEqual([...suites].toSorted());
    const steps = jobs["e2e"]?.steps ?? [];
    expect(steps.map(({ run }) => run)).toContain("pnpm test:e2e");
    // Whatever the number of parts is, the first one exists.
    expect(steps.find(({ run }) => run === "pnpm quality:scripts")?.if).toBe(
      "${{ !cancelled() && startsWith(matrix.shard, '1/') }}",
    );
  });

  // [test:fast-verification/fr-002#1]
  it("end with a verdict that needs every other job, and fails with each of them", async () => {
    const { jobs } = await readWorkflow("ci.yml");
    const { [VERDICT]: verdict, ...others } = jobs;
    const needs: string[] = [verdict?.needs ?? []].flat();
    expect(needs.toSorted()).toEqual(Object.keys(others).toSorted());
    expect(verdict?.if).toBe("${{ !cancelled() }}");
    const last = verdict?.steps.at(-1);
    expect(last?.run).toBe("exit 1");
    for (const result of ["failure", "cancelled", "skipped"]) {
      expect(last?.if).toContain(`contains(needs.*.result, '${result}')`);
    }
  });

  // [test:fast-verification/fr-003#1]
  it("start at once, except the verdict", async () => {
    const { jobs } = await readWorkflow("ci.yml");
    const waiting = Object.keys(jobs).filter((name) => jobs[name]?.needs !== undefined);
    expect(waiting).toEqual([VERDICT]);
  });

  // [test:fast-verification/fr-005#1]
  it("restore only what has no result of a test", async () => {
    const paths: unknown[] = [];
    for await (const path of glob(".github/**/*.yml", { cwd: root })) {
      const { jobs, runs } = z
        .object({
          jobs: z.record(z.string(), z.object({ steps: z.array(stepSchema) })).optional(),
          runs: z.object({ steps: z.array(stepSchema) }).optional(),
        })
        .parse(parse(await read(path)));
      const steps = [...Object.values(jobs ?? {}), ...(runs ? [runs] : [])].flatMap(
        (job) => job.steps,
      );
      const caches = steps.filter(({ uses = "" }) => uses.startsWith("actions/cache"));
      paths.push(...caches.map((step) => step.with?.["path"]));
    }
    const allowed = [
      "${{ steps.store.outputs.path }}",
      // Turborepo never stores a test there, see the test of its tasks.
      ".turbo/cache",
      "/tmp/pier.tar.zst",
    ];
    expect(new Set(paths)).toEqual(new Set(allowed));
  });

  // [test:fast-verification/fr-006-optional#1]
  it("show their durations, and do not fail without them", async () => {
    const directory = await mkdtemp(join(tmpdir(), "knit-arcade-timings-"));
    const run = (gh: string) =>
      new Promise<{ code: number | string | null | undefined; summary: string }>((resolve) => {
        const summary = join(directory, "summary.md");
        writeFileSync(join(directory, "gh"), `#!/bin/sh\n${gh}\n`, { mode: 0o755 });
        writeFileSync(summary, "");
        const env = {
          PATH: `${directory}:${process.env["PATH"]}`,
          GITHUB_STEP_SUMMARY: summary,
          GITHUB_REPOSITORY: "a/b",
          GITHUB_RUN_ID: "1",
          GITHUB_RUN_ATTEMPT: "1",
        };
        execFile(`${root}.github/scripts/timings.sh`, { env }, (error) => {
          resolve({
            code: error === null ? 0 : error.code,
            summary: readFileSync(summary, "utf8"),
          });
        });
      });
    const job = {
      name: "Unit",
      created_at: "2026-01-01T00:00:00Z",
      started_at: "2026-01-01T00:00:05Z",
      completed_at: "2026-01-01T00:00:35Z",
      conclusion: "success",
    };
    const shown = await run(`echo '${JSON.stringify({ jobs: [job] })}'`);
    expect(shown.code).toBe(0);
    expect(shown.summary).toContain("From the first job to now: **30**");
    expect(shown.summary).toContain("| Unit | 5 | 0 | 30 |");
    expect(await run("exit 1")).toEqual({ code: 0, summary: "" });
    expect((await run("echo unexpected")).code).toBe(0);
    await rm(directory, { recursive: true });
  });

  // [test:fast-verification/fr-007#1]
  it("are only replaced by a newer run of the same pull request", async () => {
    const { concurrency } = await readWorkflow("ci.yml");
    expect(concurrency).toEqual({
      group: "${{ github.workflow }}-${{ github.ref }}",
      "cancel-in-progress": "${{ github.event_name == 'pull_request' }}",
    });
  });

  // [test:fast-verification/fr-008#1]
  it("say what a change affects, and judge everything nevertheless", async () => {
    const { jobs } = await readWorkflow("ci.yml");
    const commands = Object.values(jobs).flatMap(({ steps }) => steps.map(({ run = "" }) => run));
    expect(commands).toContain(".github/scripts/affected.sh");
    const gates = commands.filter((command) =>
      /(?:specknit|specification\.ts|spec:gate).* gate/.test(command),
    );
    expect(gates).toHaveLength(1);
    expect(gates[0]).not.toContain("--base");
    const all = ["ci.yml", "package.json"].map((name) =>
      read(name === "ci.yml" ? `${DIRECTORY}/${name}` : name),
    );
    for (const content of await Promise.all(all)) {
      expect(content).not.toMatch(/turbo run[^\n]*--(?:affected|filter)/);
    }
  });
});
