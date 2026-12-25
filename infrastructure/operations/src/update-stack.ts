import { createHash } from "node:crypto";
import { setTimeout } from "node:timers/promises";

import { type Pier, PierError } from "./pier.ts";

type Update =
  | { readonly status: "unchanged" | "updated" }
  /** The new definition failed, and the one from before runs again. */
  | { readonly status: "returned"; readonly reason: string }
  /** Neither the new definition nor the one from before could be started. */
  | { readonly status: "failed"; readonly reason: string };

const FINGERPRINT = "x-knit-arcade-definition";

/** Pier adds labels to a definition, so a comparison needs a mark that survives this. */
function sign(yaml: string): string {
  const fingerprint = createHash("sha256").update(yaml).digest("hex");
  return `${FINGERPRINT}: "${fingerprint}"\n${yaml}`;
}

function isCurrent(stack: { readonly status: string; readonly yaml: string }, signed: string) {
  const [mark = ""] = signed.split("\n", 1);
  return stack.status === "running" && stack.yaml.includes(mark);
}

/** Creates a stack and waits until Compose ended. */
export async function createStack(pier: Pier, name: string, yaml: string): Promise<string> {
  const id = await pier.createStack(name, sign(yaml));
  while (true) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Pier only tells the state when asked
    const stack = await pier.findStack(name);
    if (stack?.status === "running") return id;
    if (stack?.status !== "deploying") throw new Error(`The stack ${name} could not be started`);
    // oxlint-disable-next-line eslint/no-await-in-loop -- the pause between two questions
    await setTimeout(1000);
  }
}

/**
 * Replaces the definition of a stack that exists. Its services decide what a success is: Pier waits for every service that
 * another one depends on, so a stack ends with a service that waits until the application is healthy.
 */
// [impl:production-infrastructure/fr-027#1]
export async function updateStack(
  pier: Pier,
  name: string,
  yaml: string,
  explain: () => Promise<string> = () => Promise.resolve(""),
): Promise<Update> {
  const before = await pier.findStack(name);
  if (before === undefined) throw new Error(`The stack ${name} does not exist`);
  const signed = sign(yaml);
  if (isCurrent(before, signed)) return { status: "unchanged" };

  const failure = await attempt(() => pier.replaceStack(before.id, signed));
  if (failure === undefined) return { status: "updated" };
  // The containers that failed are gone after the return.
  const reason = [failure, await explain()].filter(Boolean).join("\n");
  const second = await attempt(() => pier.replaceStack(before.id, before.yaml));
  return second === undefined
    ? { status: "returned", reason }
    : { status: "failed", reason: `${reason}. The definition from before failed too: ${second}` };
}

/** Returns the reason if Pier refuses, and `undefined` if it does not. */
export async function attempt(action: () => Promise<void>): Promise<string | undefined> {
  try {
    await action();
    return undefined;
  } catch (error) {
    if (error instanceof PierError) return error.message;
    throw error;
  }
}
