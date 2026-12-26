import { createHash } from "node:crypto";
import { setTimeout } from "node:timers/promises";

import { type Pier, PierError } from "./pier.ts";

type Update =
  | { readonly status: "unchanged" | "updated" }
  /** The new definition failed, and the one from before runs again. */
  | { readonly status: "returned"; readonly reason: string }
  /** Neither the new definition nor the one from before could be started. */
  | { readonly status: "failed"; readonly reason: string }
  /** The connection was lost, so Compose may still be working on the new definition. */
  | { readonly status: "unknown"; readonly reason: string };

interface UpdateOptions {
  /** Says more about a failure, before the containers that failed are gone. */
  readonly explain?: () => Promise<string>;
  /** Whether the definition from before starts again after a failure. */
  readonly canReturn?: boolean;
}

const FINGERPRINT = "x-knit-arcade-definition";

/**
 * Pier adds labels to a definition, so a comparison needs a mark that survives this. The environment is part of it, because a
 * container keeps a credential until it is replaced.
 */
function sign(yaml: string, environment: Readonly<Record<string, string>> = {}): string {
  const entries = Object.entries(environment).toSorted(([a], [b]) => (a < b ? -1 : 1));
  const content = JSON.stringify([yaml, entries]);
  return `${FINGERPRINT}: "${createHash("sha256").update(content).digest("hex")}"\n${yaml}`;
}

/**
 * Starts a definition, and marks it only after Pier has confirmed it. Pier remembers a new definition before it starts it, so
 * one that was interrupted would look complete.
 */
export async function applyDefinition(pier: Pier, id: string, signed: string): Promise<void> {
  await pier.replaceStack(id, signed.replace(new RegExp(`^${FINGERPRINT}: .*\\n`, "m"), ""));
  await pier.storeStack(id, signed);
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
  { explain = () => Promise.resolve(""), canReturn = true }: UpdateOptions = {},
): Promise<Update> {
  const before = await pier.findStack(name);
  if (before === undefined) throw new Error(`The stack ${name} does not exist`);
  const signed = sign(yaml, await pier.readEnvironment(before.id));
  if (isCurrent(before, signed)) return { status: "unchanged" };

  let isAnswered = true;
  const failure = await attempt(async () => {
    try {
      await applyDefinition(pier, before.id, signed);
    } catch (error) {
      isAnswered = error instanceof PierError && error.status !== undefined;
      throw error;
    }
  });
  if (failure === undefined) return { status: "updated" };
  if (!isAnswered) {
    // Pier has no lock, so a second change now would meet the first one.
    const advice =
      "The change may still be running. Look at the stack in Pier, and repeat this later";
    return { status: "unknown", reason: `${name}: ${failure}. ${advice}` };
  }
  // The containers that failed are gone after the return.
  const reason = [failure, await explain()].filter(Boolean).join("\n");
  if (!canReturn) return { status: "failed", reason };
  const second = await attempt(() => applyDefinition(pier, before.id, before.yaml));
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
