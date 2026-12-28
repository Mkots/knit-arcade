import { execFile } from "node:child_process";
import { glob, readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

import { evaluate } from "./expression.ts";
import { read, root } from "./repository.ts";

const NIGHTLY = ".github/workflows/nightly.yml";
const INVENTORY = "specs/027-fast-verification/moved-checks.md";
const OWNER = "Mkots";

const workflowSchema = z.object({
  on: z.record(z.string(), z.unknown()),
  concurrency: z.object({ group: z.string(), "cancel-in-progress": z.boolean() }),
  jobs: z.record(
    z.string(),
    z.object({
      if: z.string().optional(),
      needs: z.string().optional(),
      steps: z.array(z.object({ if: z.string().optional(), run: z.string().optional() })),
    }),
  ),
});
const readNightly = async () => workflowSchema.parse(parse(await read(NIGHTLY)));

/** Who started a run, and who started this attempt or repeated one of its jobs. */
const asks = (actor: string, repeatedBy: string) => ({
  "github.actor": actor,
  "github.triggering_actor": repeatedBy,
  "github.run_id": "7",
});

/** The paths of all files that the repository contains, without documents. */
async function findPrograms(): Promise<string[]> {
  const { stdout } = await promisify(execFile)("git", ["ls-files"], {
    cwd: root,
    maxBuffer: 16 * 1024 * 1024,
  });
  const programs = stdout
    .split("\n")
    .filter((path) => /\.(?:ts|tsx|ya?ml|sh|json|toml)$/.test(path));
  return programs.filter((path) => path !== NIGHTLY && !path.startsWith("tests/tooling/src/"));
}

describe("The workflow Nightly", () => {
  // [test:fast-verification/fr-013#1]
  it("starts by hand only, and works only for its owner", async () => {
    const { on, jobs, concurrency } = await readNightly();
    // No schedule, no call by another workflow, and no event of the repository.
    expect(on).toEqual({ workflow_dispatch: null });

    const works = (values: ReturnType<typeof asks>): string[] =>
      Object.entries(jobs).flatMap(([id, job]) =>
        id !== "owner" && evaluate(job.if ?? "'always'", values) !== false ? [id] : [],
      );
    expect(works(asks(OWNER, OWNER))).toEqual(["quality", "campaigns", "evidence"]);
    const refusal = jobs["owner"]?.steps[0];
    expect(refusal?.run).toContain("exit 1");
    expect(evaluate(refusal?.if ?? "", asks(OWNER, OWNER))).toBe(false);
    expect(evaluate(concurrency.group, asks(OWNER, OWNER))).toBe("nightly");

    const others = [
      asks("somebody", "somebody"),
      asks("github-actions[bot]", "github-actions[bot]"),
      // Somebody repeats a run of the owner, or one of its jobs. Every job asks by itself, because the first one would not run again.
      asks(OWNER, "somebody"),
      asks("somebody", OWNER),
      asks("", ""),
    ];
    for (const values of others) {
      expect(works(values), JSON.stringify(values)).toEqual([]);
      expect(evaluate(refusal?.if ?? "", values)).toBe(true);
      // It never waits in the place of a run of the owner.
      expect(evaluate(concurrency.group, values)).toBe("nightly-refused-7");
    }
    expect(concurrency["cancel-in-progress"]).toBe(false);
  });

  // [test:fast-verification/fr-013-automatic#1]
  it("is started by no program, and nothing that runs by itself starts its campaigns", async () => {
    const manual = Object.keys(
      z
        .object({ scripts: z.record(z.string(), z.string()) })
        .parse(JSON.parse(await read("package.json"))).scripts,
    ).filter((name) => name.startsWith("quality:") && name !== "quality:scripts");
    expect(manual).toContain("quality:browser");
    for (const path of await findPrograms()) {
      const content = await readFile(join(root, path), "utf8");
      expect(content, path).not.toMatch(
        /gh workflow run nightly|nightly\.yml\/dispatches|uses: .*nightly\.yml/i,
      );
      expect(content, path).not.toMatch(/workflow_run:|repository_dispatch:/);
      if (!path.startsWith(".github/") && path !== "specknit.toml" && path !== "lefthook.yml")
        continue;
      for (const name of manual) expect(content, path).not.toContain(name);
    }
  });
});

describe("The checks that only the owner starts", () => {
  // [test:fast-verification/fr-014#1]
  it("are never the only evidence for a requirement, and are all listed", async () => {
    const inventory = await read(INVENTORY);
    const moved = new Set<string>();
    for await (const path of glob("tests/*/src/campaigns/*.test.ts", { cwd: root })) {
      expect(await read(path), path).not.toContain("[test:");
      moved.add(path);
    }
    for await (const path of glob("tests/e2e*/src/**/*.spec.ts", { cwd: root })) {
      const content = await read(path);
      if (/@(?:manual|desktop|phone)\b/.test(content.replaceAll(/^import .*$/gm, "")))
        moved.add(path);
      const tagged = content.matchAll(/\[test:[^\]]+\]\n[^;]*?(?:=>|async)/g);
      for (const [start] of tagged) expect(start, path).not.toContain("@manual");
    }
    expect(moved.size).toBeGreaterThan(10);
    expect([...moved].filter((path) => !inventory.includes(path))).toEqual([]);
    for await (const path of glob("tests/*/manual.config.ts", { cwd: root })) {
      expect(await read(path), path).not.toMatch(/specknit/i);
    }
  });
});
