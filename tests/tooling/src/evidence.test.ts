import { execFile } from "node:child_process";
import { cp, glob, mkdir, mkdtempDisposable, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

import { startResult } from "@knit-arcade/evidence";
import { run, type Run } from "@knit-arcade/operations/run";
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
    if (source !== undefined) return { source, directory, projects: [] };
  }
  // The suites with a browser share their configuration, and only say in what they differ.
  const suite = await read(`${directory}/suite.ts`).catch(() => "");
  const source = /source: "(.+?)"/.exec(suite)?.[1];
  const devices = /devices: \[(.+?)\]/.exec(suite)?.[1] ?? '"desktop", "phone"';
  const projects = devices.matchAll(/"(.+?)"/g).map(([, name = ""]) => name);
  return { source, directory, projects: source === undefined ? [] : projects.toArray() };
}

/** The suites that Specknit expects a report from. */
async function readDeclaredSuites(): Promise<Suite[]> {
  return (await read("specknit.toml"))
    .matchAll(
      /^source = "(.+)"\nroot = "(.+)"\ntask = ".+"(?:\nshards = \d+)?(?:\nprojects = \[(.+)\])?$/gm,
    )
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

const HEAVY = ["property", "pages", "simulation", "load"] as const;
const COMMANDS = ["test:unit", "test:contract", "test:integration", "test:e2e"];

const readClock = () => new Date("2030-01-31T02:17:00.000Z");

/** A repository with one commit, whose checks have this result on GitHub. */
async function createRepository(checks: unknown[] = [{ conclusion: "success" }]) {
  const directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-release-"));
  const { path } = directory;
  const git: Run = (program, options) => run(program, ["-C", path, ...options]);
  const commit = async (files: Readonly<Record<string, string>>): Promise<string> => {
    for (const [name, content] of Object.entries(files)) {
      await mkdir(dirname(join(path, name)), { recursive: true });
      await writeFile(join(path, name), content);
    }
    await git("git", ["add", "--all"]);
    const author = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
    await git("git", [...author, "commit", "--quiet", "--no-verify", "--message=Change"]);
    return git("git", ["rev-parse", "HEAD"]);
  };
  await git("git", ["init", "--quiet"]);
  const first = await commit({
    ".gitignore": "reports/\nbin/\n",
    ".github/workflows/ci.yml":
      "run: node tests/tooling/src/plan-run.ts\nrun: pnpm quality:scripts\n",
    "specknit.toml": COMMANDS.map((command) => `task = "${command}"\n`).join(""),
    "apps/game-server/src/main.ts": "first",
    "games/meteor-rush/server/src/index.ts": "first",
    "docs/overview.md": "first",
  });
  // Answers like the program of GitHub, but only for the first commit.
  await mkdir(join(path, "bin"));
  const answer = `case "$*" in *--commit=${first}*) echo '${JSON.stringify(checks)}' ;; *) echo '[]' ;; esac`;
  await writeFile(join(path, "bin/gh"), `#!/bin/sh\n${answer}\n`, { mode: 0o755 });

  const start = (
    layer: (typeof HEAVY)[number],
    size: "small" | "full" = "full",
    part?: { readonly number: number; readonly of: number },
  ) =>
    startResult(
      { layer, size, seeds: [1], ...(part !== undefined && { part }) },
      { directory: join(path, "reports/quality"), run: git, now: readClock },
    );
  return {
    first,
    path,
    commit,
    start,
    /** All complete runs of a night. */
    passAll: async () => {
      for (const layer of HEAVY) await (await start(layer))("passed", []);
    },
    /** The command as a developer starts it. */
    ask: (revision: string) =>
      new Promise<{ exitCode: unknown; lines: string[] }>((resolve) => {
        const options = {
          cwd: path,
          env: { ...process.env, PATH: `${join(path, "bin")}${delimiter}${process.env["PATH"]}` },
        };
        const program = join(root, "tests/evidence/src/main.ts");
        execFile(process.execPath, [program, "--commit", revision], options, (error, output) => {
          resolve({ exitCode: error?.code ?? 0, lines: output.trim().split("\n") });
        });
      }),
    [Symbol.asyncDispose]: () => directory[Symbol.asyncDispose](),
  };
}

const find = (lines: readonly string[], layer: string) =>
  lines.find((line) => line.includes(`  ${layer}: `));

describe("The evidence for a release", () => {
  // [test:platform-quality/fr-001#2]
  it("is complete if each layer has a passed result for the commit", async () => {
    await using repository = await createRepository();
    await repository.passAll();
    const { exitCode, lines } = await repository.ask("HEAD");
    expect(lines.map((line) => line.split(":")[0])).toEqual([
      "passed    Unit",
      "passed    Property",
      "passed    Contract",
      "passed    Integration",
      "passed    End to end",
      "passed    Script size",
      "passed    Page laboratory",
      "passed    Simulation",
      "passed    Load",
    ]);
    expect(exitCode).toBe(0);
  });

  // [test:platform-quality/fr-001-missing#2]
  it("shows a run that stopped without a report or never began, and does not need it", async () => {
    await using repository = await createRepository();
    await repository.passAll();
    await repository.start("simulation");
    await rm(join(repository.path, "reports/quality/load.json"));
    const { exitCode, lines } = await repository.ask(repository.first);
    expect(find(lines, "Simulation")).toMatch(/^failed .+no result exists.+did not end\./);
    expect(find(lines, "Load")).toMatch(/^missing .+no complete run left a result\./);
    expect(find(lines, "Load")).toContain("No release needs it, the owner decides");
    expect(lines.filter((line) => line.startsWith("passed"))).toHaveLength(7);
    expect(exitCode).toBe(0);
  });

  // [test:platform-quality/fr-001-outdated#2]
  it("does not count a result after something that it checked has changed", async () => {
    await using repository = await createRepository([]);
    await repository.passAll();
    await repository.commit({ "docs/overview.md": "second" });
    expect(find((await repository.ask("HEAD")).lines, "Load")).toMatch(/^passed/);

    await repository.commit({ "apps/game-server/src/main.ts": "second" });
    const { exitCode, lines } = await repository.ask("HEAD");
    expect(find(lines, "Load")).toMatch(/^outdated .+apps\/game-server\/src\/main\.ts changed/);
    expect(find(lines, "Simulation")).toMatch(/^passed/);
    // CI did not run for this commit, and that is what a release needs.
    expect(find(lines, "Unit")).toMatch(/^missing/);
    expect(exitCode).toBe(1);

    await repository.commit({ "games/meteor-rush/server/src/index.ts": "second" });
    const next = await repository.ask("HEAD");
    expect(find(next.lines, "Simulation")).toMatch(/^outdated .+games\/meteor-rush\/server/);
  });

  it("does not count a result of a commit that nobody has", async () => {
    await using repository = await createRepository();
    await repository.passAll();
    const path = join(repository.path, "reports/quality/load.json");
    const content = await readFile(path, "utf8");
    await writeFile(path, content.replace(repository.first, "1".repeat(40)));
    const { lines } = await repository.ask("HEAD");
    expect(find(lines, "Load")).toMatch(/^outdated .+unknown commit/);
  });

  it("does not take a small run, or one on changed files, for a complete one", async () => {
    await using repository = await createRepository();
    await repository.passAll();
    const small = await repository.start("load", "small");
    await small("failed", []);
    expect(find((await repository.ask("HEAD")).lines, "Load")).toMatch(/^passed/);

    await rm(join(repository.path, "reports/quality/load.json"));
    await writeFile(join(repository.path, "docs/overview.md"), "not committed");
    await (
      await repository.start("simulation")
    )("passed", []);
    const { lines } = await repository.ask("HEAD");
    expect(find(lines, "Load")).toMatch(/^missing/);
    expect(find(lines, "Simulation")).toMatch(/^missing .+no commit has\./);
  });

  it("takes the parts of a run for a complete one only if all of them passed on one commit", async () => {
    await using repository = await createRepository();
    await repository.passAll();
    await rm(join(repository.path, "reports/quality/property.json"));
    const startPart = (number: number) => repository.start("property", "full", { number, of: 3 });
    const judge = async () => find((await repository.ask("HEAD")).lines, "Property");
    await (
      await startPart(1)
    )("passed", []);
    await (
      await startPart(3)
    )("passed", []);
    expect(await judge()).toMatch(/^missing .+no complete run left a result\./);

    const finish = await startPart(2);
    expect(await judge()).toMatch(/^failed .+did not end\./);
    const measure = { name: "test:integration", value: 1, unit: "exit code", limit: 0 };
    await finish("failed", [{ ...measure, met: false }]);
    expect(await judge()).toMatch(/^failed .+failed: test:integration\./);
    await finish("passed", []);
    expect(await judge()).toMatch(/^passed/);

    await repository.commit({ "docs/overview.md": "second" });
    await (
      await startPart(2)
    )("passed", []);
    expect(await judge()).toMatch(/^missing/);
  });

  it("names the limits that a run broke, and a file that is no result", async () => {
    await using repository = await createRepository();
    await repository.passAll();
    const measure = { name: "start of a session", value: 1200, unit: "ms", limit: 1000 };
    await (
      await repository.start("load")
    )("failed", [{ ...measure, met: false }]);
    await writeFile(join(repository.path, "reports/quality/pages.json"), '{"verdict":"passed"}');
    const { lines } = await repository.ask("HEAD");
    expect(find(lines, "Load")).toMatch(/^failed .+failed: start of a session\./);
    expect(find(lines, "Page laboratory")).toMatch(/^failed .+cannot be read\./);
  });

  it.each([
    ["failed", "Unit", [{ conclusion: "failure" }], "is failure"],
    ["failed", "Integration", [{ conclusion: "" }], "is still running"],
    ["missing", "Contract", [], "did not run for this commit"],
  ])("shows %s for the layer %s if the checks say %j", async (state, layer, checks, reason) => {
    await using repository = await createRepository(checks);
    const line = find((await repository.ask("HEAD")).lines, layer);
    expect(line).toMatch(new RegExp(`^${state} `));
    expect(line).toContain(reason);
  });

  it("does not take a layer for passed that the workflow does not run", async () => {
    await using repository = await createRepository();
    const plan = "run: node tests/tooling/src/plan-run.ts\n";
    const commit = await repository.commit({
      ".github/workflows/ci.yml": `# quality:scripts comes later\n${plan}`,
      "specknit.toml": '# task = "test:e2e"\ntask = "test:unit"\n',
    });
    const { lines } = await repository.ask(commit);
    expect(find(lines, "Script size")).toMatch(/^missing .+does not run quality:scripts yet$/);
    expect(find(lines, "End to end")).toMatch(/^missing .+does not run test:e2e yet$/);
    expect(find(lines, "Unit")).not.toContain("does not run");
  });
});
