import { execFile } from "node:child_process";
import { cp, mkdtempDisposable, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { type Group, groupSchema, readPlan } from "./plan.ts";
import { read, root } from "./repository.ts";

const run = promisify(execFile);
const maxBuffer = 64 * 1024 * 1024;

interface Outcome {
  readonly exitCode: unknown;
  readonly output: string;
}

/** Starts a program that may fail, and gives what it wrote. */
const start = (program: string, options: string[], cwd: string, env: object = {}) =>
  new Promise<Outcome>((resolve) => {
    const settings = { cwd, maxBuffer, env: { ...process.env, ...env } };
    execFile(program, options, settings, (error, stdout, stderr) => {
      resolve({ exitCode: error?.code ?? 0, output: `${stdout}${stderr}` });
    });
  });

/** This repository with its present content, as a base that pull requests can change. */
async function copyRepository() {
  const directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-plan-"));
  const { path } = directory;
  const git = async (...options: string[]): Promise<string> => {
    const author = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
    return (await run("git", ["-C", path, ...author, ...options], { maxBuffer })).stdout.trim();
  };
  const { stdout } = await run("git", ["-C", root, "ls-files", "-z"], { maxBuffer });
  await Promise.all(
    stdout
      .split("\0")
      .filter(Boolean)
      // A file that was removed and not committed yet is still in the list.
      .map((file) => cp(join(root, file), join(path, file)).catch(() => {})),
  );
  await git("init", "--quiet", "--initial-branch=main");
  // Links, which the usual pattern for directories does not cover.
  await writeFile(join(path, ".git/info/exclude"), "node_modules\n");
  await Promise.all(
    ["", "tests/tooling/", "games/meteor-rush/"].map((place) =>
      symlink(join(root, place, "node_modules"), join(path, place, "node_modules")),
    ),
  );
  // Whatever comes first in the history is only the start of it, as in the real repository.
  await git("add", "README.md");
  await git("commit", "--quiet", "--no-verify", "--message=First");
  await git("add", "--all");
  await git("commit", "--quiet", "--no-verify", "--message=Base");
  const base = await git("rev-parse", "HEAD");

  /** Makes a pull request that adds a line to each of these files, and checks its merge out as Actions does. */
  const propose = async (files: Readonly<Record<string, string>>): Promise<void> => {
    await git("reset", "--quiet", "--hard", base);
    await git("clean", "-d", "--force", "--quiet");
    for (const [file, line] of Object.entries(files)) {
      const content = await readFile(join(path, file), "utf8");
      await writeFile(join(path, file), `${content}${line}\n`);
    }
    await git("commit", "--quiet", "--no-verify", "--all", "--allow-empty", "--message=Change");
    const merge = await git("commit-tree", "HEAD^{tree}", "-p", base, "-p", "HEAD", "-m", "Merge");
    await git("reset", "--quiet", "--hard", merge);
  };
  /** Runs the job that plans. */
  const plan = async (mode: string) => {
    const file = join(path, ".git/output");
    await writeFile(file, "");
    const outcome = await start(process.execPath, ["tests/tooling/src/plan-run.ts"], path, {
      MODE: mode,
      GITHUB_OUTPUT: file,
      GITHUB_STEP_SUMMARY: join(path, ".git/summary"),
      GITHUB_REPOSITORY: "a/b",
    });
    if (outcome.exitCode !== 0) throw new Error(outcome.output);
    const outputs = new Map(
      (await readFile(file, "utf8")).split("\n").map((line): [string, string] => {
        const [name = "", ...value] = line.split("=");
        return [name, value.join("=")];
      }),
    );
    const groups = z.array(groupSchema).parse(JSON.parse(outputs.get("groups") ?? ""));
    return { base: outputs.get("base"), groups, summary: outcome.output };
  };
  return {
    path,
    base,
    git,
    propose,
    plan,
    /** The verdict on what the present commit changes. */
    judge: () =>
      start(
        process.execPath,
        ["tests/tooling/src/specification.ts", "gate", "--profile", "ci", "--base", base],
        path,
        { PATH: `${join(root, "node_modules/.bin")}${delimiter}${process.env["PATH"]}` },
      ),
    [Symbol.asyncDispose]: () => directory[Symbol.asyncDispose](),
  };
}

const namesOf = (groups: readonly Group[]): string[] => groups.map(({ name }) => name);
const idsOf = (groups: readonly Group[]): string[] =>
  groups.flatMap(({ units }) => units.map(({ id }) => id));

// Specknit takes the path of a file in a test as a link to it, and would select this test with each of these files. So the
// paths are put together here.
/** What a client of a game changes and only its own tests can notice. */
const CLIENT = join("games", "meteor-rush", "src", "announcer.ts");
const SPEC = join("specs", "019-memory-grid", "spec.md");
const SHARED = join("packages", "play-protocol", "src", "index.ts");
const SUPPORT = join("tests", "browser", "src", "shell.ts");

describe("The plan of a pull request", { timeout: 120_000 }, () => {
  let repository: Awaited<ReturnType<typeof copyRepository>>;
  beforeAll(async () => {
    repository = await copyRepository();
  }, 60_000);
  afterAll(() => repository[Symbol.asyncDispose]());

  // [test:fast-verification/fr-008#2]
  it("has the suites that a draft affects, and no others", async () => {
    await repository.propose({ [CLIENT]: "// Another line" });
    const { base, groups } = await repository.plan("affected");
    expect(base).toBe(repository.base);
    // No other game, no store and no server of the infrastructure.
    expect(namesOf(groups)).toEqual(["e2e meteor-rush", "unit and contract"]);
    expect(idsOf(groups)).toContain("knit-arcade-meteor-rush-test-unit");
  });

  it.each([
    ["a document", { "README.md": "More." }],
    ["a text of a specification", { [SPEC]: "More." }],
  ])("is empty for %s, and the verdict needs no report", async (_, change) => {
    await repository.propose(change);
    expect((await repository.plan("affected")).groups).toEqual([]);
    expect(await repository.judge()).toMatchObject({
      exitCode: 0,
      output: expect.stringContaining("gate: PASS"),
    });
  });

  it("has the tests of a requirement that got a new revision or was removed", async () => {
    await repository.propose({});
    const file = join(repository.path, SPEC);
    const content = await readFile(file, "utf8");
    for (const [id, next] of [
      ["`req:memory-grid/fr-004#1`", "`req:memory-grid/fr-004#2`"],
      ["`req:memory-grid/fr-004#1`", ""],
    ] as const) {
      expect(content).toContain(id);
      await writeFile(file, content.replace(id, next));
      const { groups } = await repository.plan("affected");
      expect(idsOf(groups)).toContain("knit-arcade-memory-grid-server-test-unit");
      // The tests are still about the first revision, so nothing passes.
      expect((await repository.judge()).exitCode).toBe(1);
    }
  });

  it("has every suite after a change of a shared package, which affects most of them", async () => {
    await repository.propose({ [SHARED]: "// Another line" });
    const { base, groups, summary } = await repository.plan("affected");
    expect(base).toBe("");
    expect(summary).toMatch(/needs \d+ suites and gets all\. (\d+) of \1 suites/);
    expect(groups).toEqual((await repository.plan("full")).groups);
  });

  it("follows the support of the tests to everything that relies on it", async () => {
    await repository.propose({ [SUPPORT]: "// Another line" });
    const { base, groups } = await repository.plan("affected");
    expect(base).toBe(repository.base);
    const support = namesOf(groups);
    expect(support.filter((name) => name.startsWith("e2e"))).toHaveLength(6);
  });

  it.each(["pnpm-lock.yaml", ".github/workflows/ci.yml", "turbo.json"])(
    "is complete after a change of %s",
    async (file) => {
      await repository.propose({ [file]: file.endsWith(".json") ? "" : "# Another line" });
      const { base, groups, summary } = await repository.plan("affected");
      // Then the verdict judges everything, and nothing has to run again when the draft becomes ready.
      expect(base).toBe("");
      const { groups: all } = await repository.plan("full");
      expect(groups).toEqual(all);
      expect(summary).toContain(`Everything counts because of "${file} changed`);
    },
  );

  // [test:fast-verification/fr-008-base#2]
  it("is complete if the base is not known, and then the verdict judges everything", async () => {
    await repository.git("reset", "--quiet", "--hard", repository.base);
    const { base, groups, summary } = await repository.plan("affected");
    expect(base).toBe("");
    expect(summary).toContain("The base is not known");
    expect(groups).toEqual((await repository.plan("full")).groups);
  });

  // [test:fast-verification/fr-001-parts#2]
  it("has every report that the gate needs, and every part exactly once, if everything counts", async () => {
    await repository.git("reset", "--quiet", "--hard", repository.base);
    const { groups } = await repository.plan("full");
    const ids = idsOf(groups);
    expect(new Set(ids).size).toBe(ids.length);
    const commands = groups.flatMap(({ units }) => units.map(({ command }) => command.join(" ")));
    const declared = [
      ...(await read("specknit.toml")).matchAll(
        /^root = "(.+)"\ntask = "(.+)"(?:\nshards = (\d+))?/gm,
      ),
    ];
    expect(declared.length).toBeGreaterThan(20);
    for (const [, directory = "", task = "", shards] of declared) {
      const { name } = z
        .object({ name: z.string() })
        .parse(JSON.parse(await read(`${directory}/package.json`)));
      const command = `pnpm exec turbo run ${task} --filter=${name}`;
      const parts = Array.from({ length: Number(shards ?? 1) }, (_, index) =>
        shards === undefined ? command : `${command} -- --shard=${index + 1}/${shards}`,
      );
      for (const part of parts) {
        expect(
          commands.filter((found) => found === part),
          part,
        ).toHaveLength(1);
      }
    }
    // Nothing that only the owner starts.
    expect(commands.filter((command) => !/ turbo run test:/.test(command))).toEqual([]);
  });

  // [test:fast-verification/fr-009-evidence#1]
  it("cannot be shortened: the verdict misses a report, and refuses one of older sources", async () => {
    await repository.propose({ [CLIENT]: "// Another line" });
    const nothing = await repository.judge();
    expect(nothing.exitCode).toBe(1);
    expect(nothing.output).toContain("test:meteor-rush/fr-012-both-keys: no result");

    const game = join(repository.path, "games", "meteor-rush");
    const tests = await start(join(game, "node_modules/.bin/vitest"), ["run"], game);
    expect(tests.exitCode, tests.output).toBe(0);
    // The report of the unit tests counts now, and the one of the browser is still missing.
    const partly = await repository.judge();
    expect(partly.exitCode).toBe(1);
    expect(partly.output).not.toContain("fr-012-both-keys: no result");
    expect(partly.output).toContain("test:meteor-rush/fr-012: no result");

    await writeFile(join(game, "src/controls.ts"), "export {};\n");
    const outdated = await repository.judge();
    expect(outdated.exitCode).toBe(1);
    expect(outdated.output).toMatch(/fr-012-both-keys.+(?:outdated|changed)/);
  });
});

const UNIT = {
  id: "arcade-test-unit",
  task: "test:unit",
  command: ["pnpm", "exec", "turbo", "run", "test:unit", "--filter=arcade"],
  shard: null,
};
const part = (index: number, total: number) => ({
  ...UNIT,
  id: `arcade-test-e2e-${index}-of-${total}`,
  shard: { index, total },
});
const describePlan = (changes: object): string =>
  JSON.stringify({
    execution: {
      version: 1,
      state: "ready",
      scope: "affected",
      fallback: [],
      units: [UNIT],
      suites: { selected: 1, total: 3 },
      problems: [],
      ...changes,
    },
  });

// [test:fast-verification/fr-009#1]
describe("A plan that is not certain", () => {
  it.each([
    ["is of another version", { version: 2 }, "version"],
    ["is not resolved", { state: "unresolved", units: [], problems: ["no task"] }, "no task"],
    ["says nothing about its state", { state: undefined }, "state"],
    ["is ready without a unit", { units: [] }, "ready and has 0 units"],
    ["has nothing to run and a unit", { state: "nothing" }, "nothing and has 1 units"],
    ["names a unit twice", { units: [UNIT, UNIT] }, "a unit twice"],
    ["lost a part", { units: [part(1, 3), part(3, 3)] }, "parts 1, 3 of 3"],
    [
      "has a part twice",
      { units: [part(1, 2), { ...part(1, 2), id: "arcade-test-e2e-2-of-2" }] },
      "parts 1, 1 of 2",
    ],
    ["has a unit without a command", { units: [{ ...UNIT, command: [] }] }, "command"],
    [
      "starts what only the owner may start",
      { units: [{ ...UNIT, task: "quality:browser" }] },
      "task",
    ],
  ])("stops the run if it %s", (_, changes, reason) => {
    expect(() => readPlan(describePlan(changes), { isFull: false })).toThrow(reason);
  });

  it("stops a complete run that would leave out a suite", () => {
    const all = { scope: "full", suites: { selected: 3, total: 3 } };
    expect(readPlan(describePlan(all), { isFull: true }).units).toHaveLength(1);
    expect(() => readPlan(describePlan({ ...all, scope: "affected" }), { isFull: true })).toThrow(
      "full plan",
    );
    const less = { scope: "full", suites: { selected: 2, total: 3 } };
    expect(() => readPlan(describePlan(less), { isFull: true })).toThrow("2 of 3");
    expect(() => readPlan("specknit failed", { isFull: false })).toThrow("JSON");
  });
});

/** A program that writes its argument to a file and ends with this code. */
const print = (file: string, code: number) =>
  `require("node:fs").writeFileSync(${JSON.stringify(file)}, process.argv[1]); process.exit(${code})`;

// [test:fast-verification/fr-010#1]
describe.each([true, false])("The units of a runner, next to each other: %s", (together) => {
  it("start as the plan says, and one that fails stops no other one", async () => {
    await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-units-"));
    const argument = "$(touch stolen); `id` && echo 'a b' > c";
    const units = [3, 0, 0].map((code, index) => ({
      id: `unit-${index}`,
      command: [process.execPath, "--eval", print(`${index}.txt`, code), argument],
    }));
    units.push({ id: "unknown", command: ["no-such-program"] });
    const group = { name: "a", pier: false, build: false, browser: false, together, units };
    const program = join(root, "tests/tooling/src/run-units.ts");
    const { exitCode, output } = await start(process.execPath, [program], directory.path, {
      GROUP: JSON.stringify(group),
    });
    expect(exitCode).toBe(1);
    expect(output.match(/^::error::.+$/gm)?.toSorted()).toEqual([
      "::error::unit-0 failed",
      "::error::unknown failed",
    ]);
    for (const index of units.slice(0, 3).keys()) {
      expect(await readFile(join(directory.path, `${index}.txt`), "utf8")).toBe(argument);
    }
    const passing = { ...group, units: units.slice(1, 3) };
    const passed = await start(process.execPath, [program], directory.path, {
      GROUP: JSON.stringify(passing),
    });
    expect(passed.exitCode).toBe(0);
  });
});
