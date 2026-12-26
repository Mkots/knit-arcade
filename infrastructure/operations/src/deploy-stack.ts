import { setTimeout } from "node:timers/promises";

import { DEFINITION, TAG_PATTERN } from "./deployment-tag.ts";
import { type Pier, PierError } from "./pier.ts";
import { applyDefinition, attempt } from "./update-stack.ts";

type Result =
  | { readonly status: "deployed" }
  /** The tag failed, and what ran before runs again. */
  | { readonly status: "returned"; readonly reason: string }
  /** Neither the tag nor what ran before could be started. */
  | { readonly status: "failed"; readonly reason: string }
  /** Nobody knows what runs, because the connection was lost or another deployment came between. */
  | { readonly status: "unknown"; readonly reason: string };

interface StackOptions {
  readonly tag: string;
  readonly repository: string;
  /** Says more about a failure, before the containers that failed are gone. */
  readonly explain: () => Promise<string>;
}

type End =
  | { readonly status: "success" }
  | { readonly status: "failed" | "unknown"; readonly reason: string };

const PAUSE_MS = 2000;
const TIMEOUT_MS = 20 * 60_000;
/** One lost answer means nothing, because Pier goes on without us. */
const MAX_SILENCE = 30;

/**
 * Lets Pier deploy a tag, and waits for the end. The services decide what a success is, as for the update of a definition. Pier
 * leaves a version that failed, so this brings back the one from before.
 */
// [impl:production-infrastructure/fr-027#1]
export async function deployStack(
  pier: Pier,
  { id, name, yaml }: { readonly id: string; readonly name: string; readonly yaml: string },
  { tag, repository, explain }: StackOptions,
): Promise<Result> {
  // Pier only remembers a tag that was deployed with success.
  const { last_deployed_tag: before } = await connect(pier, id, { name, repository });
  const end = await runTag(pier, id, tag);
  if (end.status === "success") return { status: "deployed" };
  if (end.status === "unknown") return { status: "unknown", reason: `${name}: ${end.reason}` };

  const reason = [end.reason, await explain()].filter(Boolean).join("\n");
  const second = await bringBack(pier, id, { tag: before, yaml });
  return second === undefined
    ? { status: "returned", reason }
    : { status: "failed", reason: `${reason}. What ran before failed too: ${second}` };
}

/** Restores the connection to the repository, and returns what Pier knew before. */
async function connect(
  pier: Pier,
  id: string,
  { name, repository }: { readonly name: string; readonly repository: string },
) {
  // A pushed tag alone must not change production.
  await pier.disableAutomaticDeployment(id);
  const present = await pier.readSource(id);
  const source = {
    git_repo_url: repository,
    build_strategy: "docker-compose",
    root_path: name,
    compose_path: DEFINITION,
    deploy_strategy: "tag",
    git_tag_pattern: TAG_PATTERN,
  } as const;
  const isConnected =
    present.git_repo_url === source.git_repo_url &&
    present.build_strategy === source.build_strategy &&
    present.root_path === source.root_path &&
    present.compose_path === source.compose_path &&
    present.deploy_strategy === source.deploy_strategy &&
    present.git_tag_pattern === source.git_tag_pattern;
  if (!isConnected) await pier.writeSource(id, source);
  return present;
}

async function bringBack(
  pier: Pier,
  id: string,
  { tag, yaml }: { readonly tag: string | null; readonly yaml: string },
): Promise<string | undefined> {
  if (tag === null) return attempt(() => applyDefinition(pier, id, yaml));
  const end = await runTag(pier, id, tag);
  return end.status === "success" ? undefined : end.reason;
}

async function runTag(pier: Pier, id: string, tag: string): Promise<End> {
  try {
    return await follow(pier, id, { tag, deployment: await start(pier, id, tag) });
  } catch (error) {
    if (!(error instanceof PierError)) throw error;
    const status = error.status === undefined ? "unknown" : "failed";
    return { status, reason: error.message };
  }
}

async function follow(
  pier: Pier,
  id: string,
  { tag, deployment }: { readonly tag: string; readonly deployment: string },
): Promise<End> {
  const deadline = Date.now() + TIMEOUT_MS;
  let silence = 0;
  while (silence < MAX_SILENCE && Date.now() < deadline) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the pause between two questions
    await setTimeout(PAUSE_MS);
    // oxlint-disable-next-line eslint/no-await-in-loop -- Pier only tells the state when asked
    const state = await askDeployment(pier, id, deployment);
    silence = state === undefined ? silence + 1 : 0;
    const end = state && findEnd(state, tag);
    if (end !== undefined) return end;
  }
  const advice = "It may still be running. Look at the stack in Pier, and repeat this later";
  return { status: "unknown", reason: `Pier did not say how ${tag} ended. ${advice}` };
}

/** Returns nothing while the deployment runs. */
function findEnd(
  { status, build_log: log }: { readonly status: string; readonly build_log: string | null },
  tag: string,
): End | undefined {
  if (status === "success") return { status };
  if (status === "failed") {
    const lines = (log ?? "").trimEnd().split("\n").slice(-10);
    return { status, reason: `Pier could not deploy ${tag}\n${lines.join("\n")}` };
  }
  if (status !== "cancelled") return undefined;
  const reason = `Another deployment took the place of ${tag}. Look at it in Pier, and repeat this`;
  return { status: "unknown", reason };
}

/** Pier accepts three deployments at once, and then one every six seconds. */
async function start(pier: Pier, id: string, tag: string, attempts = 10): Promise<string> {
  try {
    return await pier.startDeployment(id, tag);
  } catch (error) {
    const isTooEarly = error instanceof PierError && error.status === 429;
    if (!isTooEarly || attempts === 1) throw error;
  }
  await setTimeout(6000);
  return start(pier, id, tag, attempts - 1);
}

/** Returns nothing without an answer. Pier also needs a moment until it knows a new deployment. */
async function askDeployment(pier: Pier, id: string, deployment: string) {
  try {
    return await pier.readDeployment(id, deployment);
  } catch (error) {
    if (error instanceof PierError) return undefined;
    throw error;
  }
}
