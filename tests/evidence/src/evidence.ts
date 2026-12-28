import { readChecks } from "@knit-arcade/operations/github";
import type { Run } from "@knit-arcade/operations/run";

import { type HeavyLayer, LAYERS } from "./layers.ts";
import { readResult } from "./result.ts";

/** What makes CI take its tests from the list of reports. */
const PLAN = "tests/tooling/src/plan-run.ts";

interface Judgement {
  readonly state: "passed" | "failed" | "missing" | "outdated";
  readonly reason: string;
}

interface Context {
  /** Where the complete runs left their files. */
  readonly directory: string;
  readonly run: Run;
}

/** Says for each layer whether it has a passed result that counts for the commit, and whether a release needs it. */
// [impl:platform-quality/fr-001#2]
export async function judgeLayers(
  commit: string,
  { directory, run }: Context,
): Promise<(Judgement & { readonly title: string; readonly isNeeded: boolean })[]> {
  const [checks, commands] = await Promise.all([
    readChecks(commit, run),
    readCommands(commit, run),
  ]);
  return Promise.all(
    LAYERS.map(async (layer) => {
      const { state, reason } =
        "command" in layer
          ? judgeChecks(checks, layer.command, commands)
          : await judgeResult(commit, layer, { directory, run });
      return { title: layer.title, state, reason, isNeeded: "command" in layer };
    }),
  );
}

/** What the workflow CI of this commit runs: its own commands, and those that its plan takes from the list of reports. */
async function readCommands(commit: string, run: Run): Promise<string> {
  const show = async (path: string): Promise<string> =>
    (await run("git", ["show", `${commit}:${path}`])).replaceAll(/^\s*#.*$/gm, "");
  const workflow = await show(".github/workflows/ci.yml");
  if (!workflow.includes(PLAN)) return workflow;
  const tasks = (await show("specknit.toml")).match(/^task = ".+"$/gm) ?? [];
  return [workflow, ...tasks].join("\n");
}

/** A workflow that passed says nothing about a layer that it does not run. */
function judgeChecks(checks: string, command: string, commands: string): Judgement {
  if (!commands.includes(command)) {
    return { state: "missing", reason: `the workflow CI does not run ${command} yet` };
  }
  if (checks === "success") return { state: "passed", reason: "in the workflow CI of this commit" };
  if (checks === "missing") {
    return { state: "missing", reason: "the workflow CI did not run for this commit on main" };
  }
  return { state: "failed", reason: `the workflow CI of this commit is ${checks}` };
}

async function judgeResult(
  commit: string,
  { name, paths }: { readonly name: HeavyLayer; readonly paths: readonly string[] },
  { directory, run }: Context,
): Promise<Judgement> {
  const result = await readResult(directory, name);
  if (result === undefined) return { state: "missing", reason: "no complete run left a result" };
  if (result === "unreadable") return { state: "failed", reason: "its result cannot be read" };
  const origin = `the run of ${result.startedAt} on ${result.commit.slice(0, 7)}`;
  if (result.verdict === "running" || result.endedAt === undefined) {
    return { state: "failed", reason: `no result exists, because ${origin} did not end` };
  }
  if (result.verdict !== "passed") {
    return { state: "failed", reason: `${origin} ${describeEnd(result)}` };
  }
  if (result.dirty) {
    return { state: "missing", reason: `${origin} had changes that no commit has` };
  }
  const [changed] = await findChanges(result.commit, commit, { paths, run });
  if (changed !== undefined) return { state: "outdated", reason: `${changed} after ${origin}` };
  return { state: "passed", reason: `in ${origin}` };
}

type Ended = Exclude<Awaited<ReturnType<typeof readResult>>, "unreadable" | undefined>;

function describeEnd({ verdict, measures }: Ended): string {
  const broken = measures.filter(({ met }) => !met).map(({ name }) => name);
  const verb = verdict === "invalid" ? "was invalid" : "failed";
  return broken.length === 0 ? verb : `${verb}: ${[...new Set(broken)].join(", ")}`;
}

/** What changed between two commits, in words. A commit that Git does not know could have changed everything. */
async function findChanges(
  from: string,
  to: string,
  { paths, run }: { readonly paths: readonly string[]; readonly run: Run },
): Promise<string[]> {
  if (from === to) return [];
  const known = await run("git", ["rev-list", "--no-walk", "--ignore-missing", from]);
  if (known !== from) return ["an unknown commit was replaced"];
  const patterns = paths.map((path) => `:(glob)${path}`);
  const options = ["diff", "--name-only", "--no-renames", from, to, "--", ...patterns];
  const files = await run("git", options);
  return files === "" ? [] : files.split("\n").map((file) => `${file} changed`);
}
