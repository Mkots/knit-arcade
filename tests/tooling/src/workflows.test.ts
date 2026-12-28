import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import {
  glob,
  mkdir,
  mkdtemp,
  mkdtempDisposable,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

import { type Context, evaluate } from "./expression.ts";
import { findPackages, read, root } from "./repository.ts";

const permissionsSchema = z.record(z.string(), z.enum(["read", "write"]));
const concurrencySchema = z.object({
  group: z.string(),
  "cancel-in-progress": z.union([z.boolean(), z.string()]),
});
const stepSchema = z.object({
  id: z.string().optional(),
  env: z.record(z.string(), z.unknown()).optional(),
  uses: z.string().optional(),
  run: z.string().optional(),
  if: z.string().optional(),
  with: z.record(z.string(), z.unknown()).optional(),
});
const jobSchema = z.object({
  name: z.string(),
  needs: z.union([z.string(), z.array(z.string())]).optional(),
  "runs-on": z.string(),
  permissions: permissionsSchema.optional(),
  concurrency: concurrencySchema.optional(),
  environment: z.union([z.string(), z.object({ name: z.string() })]).optional(),
  if: z.string().optional(),
  strategy: z
    .object({
      matrix: z.object({
        include: z
          .union([
            // The plan makes it.
            z.string(),
            z.array(z.object({ name: z.string(), tasks: z.string(), part: z.string().optional() })),
          ])
          .optional(),
        target: z.array(z.object({ platform: z.string(), runner: z.string() })).optional(),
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

function readEntries(job: z.infer<typeof jobSchema> | undefined) {
  const include = job?.strategy?.matrix.include ?? [];
  if (typeof include === "string") throw new Error("Only the plan knows these entries");
  return include;
}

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
    expect(commands).toContain("node tests/tooling/src/run-units.ts");
  });

  it("run what takes long without a secret, and with the right to read only", async () => {
    const content = await read(`${DIRECTORY}/nightly.yml`);
    expect(content).not.toMatch(/\bsecrets\b|continue-on-error|environment:/);
    const { permissions, jobs } = await readWorkflow("nightly.yml");
    expect(permissions).toEqual({ contents: "read" });
    expect(Object.values(jobs).filter((job) => job.permissions !== undefined)).toEqual([]);

    const { scripts } = z
      .object({ scripts: z.record(z.string(), z.string()) })
      .parse(JSON.parse(await read("package.json")));
    const entries = ["quality", "campaigns"].flatMap((id) => readEntries(jobs[id]));
    const tasks = entries.flatMap(({ tasks: own }) => own.split(" "));
    expect(tasks.filter((task) => !(task in scripts))).toEqual([]);
    const parts = entries.filter(({ tasks: own }) => own.split(" ").includes("quality:properties"));
    // A missing part would leave properties that nobody checks with many cases.
    expect(parts.map(({ part }) => part)).toEqual(
      parts.map((_, index) => `${index + 1}/${parts.length}`),
    );
    // Whatever only the owner starts is in it. The load test needs a computer like the one of production.
    const campaigns = (await findPackages())
      .flatMap(({ scripts: own }) => Object.keys(own))
      .filter((name) => name.startsWith("quality:"));
    expect([...new Set([...tasks, "quality:scripts", "quality:load"])]).toEqual(
      expect.arrayContaining(campaigns),
    );
    for (const id of ["quality", "campaigns"]) {
      const steps = jobs[id]?.steps ?? [];
      // Also after a failure, so that the results show it.
      expect(steps).toContainEqual(
        expect.objectContaining({
          if: "${{ !cancelled() }}",
          with: expect.objectContaining({ path: expect.stringMatching(/^reports\//) }),
        }),
      );
    }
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
      const unsafe = scripts.filter((script) => script.includes("${{"));
      expect(unsafe, path).toEqual([]);
    }
  });
});

// [test:cms-cli/fr-017#1]
describe("The CLI of a release", () => {
  it("is built on each platform, and the deployment does not wait for it", async () => {
    const { jobs } = await readWorkflow("release.yml");
    const { cli, "cli-attach": attach } = jobs;
    expect(cli?.strategy?.matrix.target).toEqual([
      { platform: "linux-x64", runner: "ubuntu-latest" },
      { platform: "linux-arm64", runner: "ubuntu-24.04-arm" },
      { platform: "macos-arm64", runner: "macos-latest" },
    ]);
    expect(cli?.["runs-on"]).toBe("${{ matrix.target.runner }}");
    expect(cli?.permissions).toEqual({ contents: "read" });
    expect(attach?.permissions).toEqual({ contents: "write" });
    expect([cli?.needs, attach?.needs]).toEqual(["plan", "cli"]);
    // Only these two depend on the CLI. The deployment waits for others.
    const waiting = Object.entries(jobs).filter(([, { needs = [] }]) =>
      [needs].flat().some((id) => id.startsWith("cli")),
    );
    expect(waiting.map(([id]) => id)).toEqual(["cli-attach"]);
  });

  it("is started after the build and before anybody can get it", async () => {
    const { cli } = (await readWorkflow("release.yml")).jobs;
    const steps = cli?.steps ?? [];
    const find = (text: string) =>
      steps.findIndex(({ run = "", uses = "" }) => `${run}${uses}`.includes(text));
    const order = ["build:executable", "check-executable.ts", "tar ", "actions/upload-artifact"];
    const places = order.map(find);
    expect(places).not.toContain(-1);
    expect(places).toEqual(places.toSorted((a, b) => a - b));
    expect(steps[places[0] ?? -1]?.env).toEqual({ KNIT_CMS_VERSION: "${{ env.VERSION }}" });
    expect(steps[places[1] ?? -1]?.run).toMatch(
      / apps\/cms-cli\/dist\/knit-cms "\$\{VERSION#v\}"$/,
    );
  });

  it("is packed and attached with its checksums", async () => {
    const { cli, "cli-attach": attach } = (await readWorkflow("release.yml")).jobs;
    const pack = cli?.steps.find(({ run }) => run?.startsWith("tar "))?.run;
    await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-cli-"));
    const at = (path: string) => join(directory.path, path);
    await mkdir(at("apps/cms-cli/dist"), { recursive: true });
    await mkdir(at("cli"));
    await writeFile(at("apps/cms-cli/dist/knit-cms"), "a program", { mode: 0o755 });
    await writeFile(at("apps/cms-cli/dist/main.mjs"), "not for the archive");
    // A stand-in for GitHub.
    await writeFile(at("gh"), '#!/bin/sh\necho "$@" > "$RUNNER_TEMP/calls"\n', { mode: 0o755 });
    const execute = async (script = "", variables = {}) => {
      const env = {
        PATH: `${directory.path}:${process.env["PATH"]}`,
        RUNNER_TEMP: directory.path,
        VERSION: "v1.2.3",
        ...variables,
      };
      const options = { cwd: directory.path, env };
      return (await promisify(execFile)("bash", ["-ec", script], options)).stdout;
    };
    const archives = [];
    for (const { platform } of cli?.strategy?.matrix.target ?? []) {
      const archive = `knit-cms-${platform}.tar.gz`;
      await execute(pack, { PLATFORM: platform });
      await rename(at(archive), at(`cli/${archive}`));
      expect(await execute(`tar -tzf cli/${archive}`)).toBe("knit-cms\n");
      archives.push(archive);
    }
    await execute(attach?.steps.at(-1)?.run);
    const checked = await execute("cd cli && sha256sum --check knit-cms-checksums.txt");
    expect(checked.trim().split("\n")).toEqual(
      archives.toSorted().map((archive) => `${archive}: OK`),
    );
    expect((await readFile(at("calls"), "utf8")).trim()).toBe(
      `release upload v1.2.3 ${archives.toSorted().join(" ")} knit-cms-checksums.txt --clobber`,
    );
  });
});

describe("The checks of a pull request", () => {
  const VERDICT = "specification";

  // [test:fast-verification/fr-002#1]
  it("end with a verdict that needs every other job, and fails with each of them", async () => {
    const { jobs } = await readWorkflow("ci.yml");
    const { [VERDICT]: verdict, ...others } = jobs;
    const needs: string[] = [verdict?.needs ?? []].flat();
    expect(needs.toSorted()).toEqual(Object.keys(others).toSorted());
    expect(verdict?.if).toBe("${{ !cancelled() }}");
    const { if: condition } = verdict?.steps.find(({ run }) => run === "exit 1") ?? {};
    const judge = (results: Readonly<Record<string, string>>, groups = "[{}]"): unknown => {
      const context: Context = { "needs.plan.outputs.groups": groups };
      for (const [id, result] of Object.entries(results)) context[`needs.${id}.result`] = result;
      return evaluate(condition ?? "", context);
    };
    const passed = { plan: "success", static: "success", test: "success" };
    expect(judge(passed)).toBe(false);
    for (const id of Object.keys(passed)) {
      for (const result of ["failure", "cancelled", "skipped"]) {
        expect(judge({ ...passed, [id]: result }), `${id} ${result}`).toBe(true);
      }
    }
    // Only a plan without any test may leave them out.
    expect(judge({ ...passed, test: "skipped" }, "[]")).toBe(false);
    expect(judge({ ...passed, test: "failure" }, "[]")).toBe(true);
    expect(judge({ ...passed, plan: "failure", test: "skipped" }, "")).toBe(true);
  });

  // [test:fast-verification/fr-003#2]
  it("start at once, except the tests, which need the plan, and the verdict", async () => {
    const { jobs } = await readWorkflow("ci.yml");
    const waiting = Object.entries(jobs).flatMap(([id, { needs }]) =>
      needs === undefined ? [] : [[id, needs]],
    );
    expect(Object.fromEntries(waiting)).toEqual({
      test: "plan",
      [VERDICT]: ["plan", "static", "test"],
    });
    // What no plan selects runs for every change.
    const commands = jobs["static"]?.steps.map(({ run = "" }) => run) ?? [];
    expect(commands).toContain("pnpm quality:scripts");
    for (const task of ["typecheck", "lint", "analyze", "secrets:history", "spec:lint"]) {
      expect(commands).toContainEqual(
        expect.stringMatching(new RegExp(`turbo run .*\\b${task}\\b`, "s")),
      );
    }
  });

  // [test:fast-verification/fr-011#1]
  it("have the name that a merge needs only after everything was judged", async () => {
    const { on, jobs } = await readWorkflow("ci.yml");
    // Without the last one, a draft would become ready with the verdict of a draft.
    expect(on["pull_request"]).toEqual({
      types: ["opened", "synchronize", "reopened", "ready_for_review"],
    });
    const verdict = jobs[VERDICT];
    const mode = jobs["plan"]?.steps.find(({ id }) => id === "plan")?.env?.["MODE"];
    const gate = verdict?.steps.find(({ run = "" }) => run.includes(" gate "));
    expect(gate?.run).toContain('${BASE:+--base "$BASE"}');
    const describeRun = (event: string, isDraft: boolean) => {
      const context: Context = {
        "github.event_name": event,
        "github.event.pull_request.draft": isDraft,
        "needs.plan.outputs.base": "the base",
      };
      return [verdict?.name, mode, gate?.env?.["BASE"]].map((text) =>
        evaluate(String(text), context),
      );
    };
    expect(describeRun("pull_request", true)).toEqual([
      "Affected tests only (draft)",
      "affected",
      "the base",
    ]);
    expect(describeRun("pull_request", false)).toEqual(["Specification and gate", "full", ""]);
    expect(describeRun("push", false)).toEqual(["Specification and gate", "main", ""]);
    // Only a complete verification of a pull request leaves a proof, and only after the step that fails.
    const steps = verdict?.steps ?? [];
    const proof = steps.find(({ id }) => id === "tested");
    expect(steps.indexOf(proof ?? {})).toBeGreaterThan(
      steps.findIndex(({ run }) => run === "exit 1"),
    );
    const leavesProof = (event: string, base: string, earlier: string) =>
      evaluate(proof?.if ?? "", {
        "github.event_name": event,
        "needs.plan.outputs.base": base,
        "needs.plan.outputs.proof": earlier,
      });
    expect(leavesProof("pull_request", "", "")).toBe(true);
    // Only a part was judged, or nothing.
    expect(leavesProof("pull_request", "the base", "")).toBe(false);
    expect(leavesProof("pull_request", "", "https://example.com/7")).toBe(false);
    expect(leavesProof("push", "", "")).toBe(false);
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
});
