/**
 * Decides what a run of CI has to test, and divides it between runners. Only tests that run automatically are in a plan. What
 * takes hours is no part of it, whatever a change affects.
 *
 * A draft gets the tests that its changes affect. Everything else gets all of them, unless a run of the same pull request has
 * verified the same content completely.
 */
import { execFile } from "node:child_process";
import { appendFile } from "node:fs/promises";
import { promisify } from "node:util";

import { z } from "zod";

import { divideUnits, type Execution, readPlan } from "./plan.ts";
import { findProof } from "./reuse.ts";

const environment = z
  .object({
    /** `affected` for a draft, `full` for every other pull request, and `main` after a merge. */
    MODE: z.enum(["affected", "full", "main"]),
    GITHUB_OUTPUT: z.string(),
    GITHUB_STEP_SUMMARY: z.string(),
    GITHUB_REPOSITORY: z.string(),
    ImageOS: z.string().default("unknown"),
  })
  .parse(process.env);

/** Their image is only stored for everybody by a run on main that starts the tests with it. */
const PIER = "tests/infrastructure/src/pier";

/** The pinned version, as `pnpm exec` finds it. */
const SPECKNIT = "node_modules/.bin/specknit";

const run = promisify(execFile);
const maxBuffer = 64 * 1024 * 1024;

async function git(...options: string[]): Promise<string> {
  const { stdout } = await run("git", options, { maxBuffer });
  return stdout.trim();
}

/** The commit, or nothing if the history does not have it. */
const findCommit = (name: string): Promise<string | undefined> =>
  git("rev-parse", "--verify", "--quiet", "--end-of-options", `${name}^{commit}`).catch(
    () => undefined,
  );

/** Specknit ends with an error for a plan that is not certain, and still says why. */
async function askSpecknit(base: string): Promise<string> {
  const options = ["tests", "--base", base, "--json"];
  try {
    return (await run(SPECKNIT, options, { maxBuffer })).stdout;
  } catch (error) {
    const { stdout, stderr } = z.object({ stdout: z.string(), stderr: z.string() }).parse(error);
    if (stdout.trim() === "") throw new Error(`specknit tests failed: ${stderr}`, { cause: error });
    return stdout;
  }
}

/** Compares with the first commit of the history, so every requirement is new and every suite has to run. */
async function planAll(): Promise<Execution> {
  const [first = ""] = (await git("rev-list", "--max-parents=0", "HEAD")).split("\n").slice(-1);
  return readPlan(await askSpecknit(first), { isFull: true });
}

interface Decision {
  /** Nothing if everything counts. */
  readonly base?: string;
  /** The address of the run that has verified this content. */
  readonly proof?: string;
  readonly plan?: Execution;
  readonly reason: string;
}

async function decide(): Promise<Decision> {
  if (environment.MODE === "affected") {
    // Actions tests the merge of the pull request, so its first parent is the base. Any other commit says nothing about one.
    const base = (await findCommit("HEAD^2")) && (await findCommit("HEAD^1"));
    if (base === undefined) {
      return { plan: await planAll(), reason: "The base is not known" };
    }
    const answer = await askSpecknit(base);
    const plan = readPlan(answer, { isFull: false });
    const reason = `What changed since ${base}, scope ${plan.scope}`;
    // Without a base, the verdict judges everything as well, so nothing has to run again when this draft becomes ready.
    if (plan.scope === "full") return { plan: readPlan(answer, { isFull: true }), reason };
    const { selected, total } = plan.suites;
    if (selected * 2 <= total) return { base, plan, reason };
    // They need nearly all runners anyway, so the others cost little.
    return { plan: await planAll(), reason: `${reason}, needs ${selected} suites and gets all` };
  }
  const proof = await findProofOfContent();
  if (proof !== undefined) return { proof, reason: `The same content has passed in ${proof}` };
  return { plan: await planAll(), reason: "The complete automatic verification" };
}

async function request(path: string): Promise<unknown> {
  return JSON.parse((await run("gh", ["api", path], { maxBuffer })).stdout);
}

async function findProofOfContent(): Promise<string | undefined> {
  const head = await findCommit("HEAD^2");
  if (head === undefined) return undefined;
  if (environment.MODE === "main") {
    const image = await git("diff", "--name-only", "HEAD^1", "HEAD", "--", PIER);
    if (image !== "") return undefined;
  }
  const tested = {
    repository: environment.GITHUB_REPOSITORY,
    head,
    tree: await git("rev-parse", "HEAD^{tree}"),
    image: environment.ImageOS,
  };
  return findProof(tested, request).catch((error: unknown) => {
    console.log(`No earlier run can be found, so everything runs: ${String(error)}`);
    return undefined;
  });
}

const { base = "", proof = "", plan, reason } = await decide();
const groups = divideUnits(plan?.units ?? []);
const outputs = { base, proof, groups: JSON.stringify(groups) };
await appendFile(
  environment.GITHUB_OUTPUT,
  Object.entries(outputs)
    .map(([name, value]) => `${name}=${value}\n`)
    .join(""),
);
const lines = [
  "### What this run tests",
  "",
  `${reason}. ${plan?.suites.selected ?? 0} of ${plan?.suites.total ?? "all"} suites on ${groups.length} runners.`,
  "",
  // Compared with the first commit, everything has changed.
  ...(environment.MODE === "affected" ? (plan?.fallback ?? []) : []).map(
    (cause) => `- Everything counts because of ${JSON.stringify(cause)}`,
  ),
  ...groups.map(({ name, units }) => `- **${name}**: ${units.map(({ id }) => id).join(", ")}`),
  "",
].join("\n");
console.log(lines);
await appendFile(environment.GITHUB_STEP_SUMMARY, `${lines}\n`);
