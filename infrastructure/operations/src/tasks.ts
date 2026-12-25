import { insertImage, readDefinition } from "./inventory.ts";
import type { Pier } from "./pier.ts";
import { requireDisk } from "./preflight.ts";
import { Refusal } from "./refusal.ts";
import { updateStack } from "./update-stack.ts";

const JOBS = "knit-arcade-jobs";
const BACKUP = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/;
/** In the order in which they have to start again. The migrations bring an older schema up to date. */
const STOPPED = ["knit-arcade-errors", "knit-arcade-migrations", "knit-arcade-api"];

interface RestoreOptions {
  readonly pier: Pier;
  readonly backup: string;
  readonly target: "isolated" | "production";
}

/** Makes a backup now, and returns what the job said about it. */
export async function backUp(pier: Pier): Promise<string> {
  await requireDisk(pier);
  return runTask(pier, ["backup"]);
}

/** Restores a backup into nothing but the container of the job, and for production also into the running platform. */
export async function restore({ pier, backup, target }: RestoreOptions): Promise<string> {
  if (!BACKUP.test(backup)) throw new Refusal(`${backup} is not the name of a backup`);
  await requireDisk(pier);
  // A backup that cannot be restored is refused while everything still runs.
  const checked = await runTask(pier, ["restore", backup, "isolated"]);
  if (target === "isolated") return checked;

  const start = await stop(pier);
  try {
    return await runTask(pier, ["restore", backup, "production"]);
  } finally {
    await start();
  }
}

/** Stops what writes the data, and returns the function that starts it again. */
async function stop(pier: Pier): Promise<() => Promise<void>> {
  const found = await Promise.all(STOPPED.map((name) => pier.findStack(name)));
  const stacks = found.filter((stack) => stack !== undefined);
  const placeholder = await readDefinition("placeholder.yaml");
  /* oxlint-disable eslint/no-await-in-loop -- one after the other, because the order matters */
  for (const { id } of stacks.toReversed()) await pier.replaceStack(id, placeholder);
  return async () => {
    for (const { id, yaml } of stacks) await pier.replaceStack(id, yaml);
  };
  /* oxlint-enable eslint/no-await-in-loop */
}

/**
 * Runs a command of the jobs once. The service exists only until the command ended, because Compose would start it again with
 * the next change of the stack.
 */
async function runTask(pier: Pier, command: readonly string[]): Promise<string> {
  const stack = await pier.findStack(JOBS);
  const image = /^ {2}schedule:\n {4}image: "?([^"\n]+)"?$/m.exec(stack?.yaml ?? "")?.[1];
  if (image === undefined) throw new Refusal("The jobs are not deployed yet");
  const jobs = insertImage(await readDefinition("jobs.yaml"), image);
  const task = insertImage(await readDefinition("task.yaml"), image);

  const readOutput = async () => (await pier.readLogs(`pier-${JOBS}-task-1`, 20)).join("\n");
  const update = await updateStack(pier, JOBS, addTask(jobs, task, command), readOutput);
  if ("reason" in update) throw new Error(update.reason);
  const output = await readOutput();
  const removal = await updateStack(pier, JOBS, jobs);
  if ("reason" in removal) throw new Error(`The task ended, but: ${removal.reason}`);
  return output;
}

/** Adds the service to the stack of the jobs, and lets the stack wait until it ended. */
export function addTask(jobs: string, task: string, command: readonly string[]): string {
  const service = task.slice(task.indexOf("  task:\n"));
  const list = ["node", "/app/main.mjs", ...command].map((word) => `\n      - ${word}`).join("");
  // Functions, because `$` has a meaning in a replacement text.
  return jobs
    .replace("  # {{task}}\n", () => `${service.replace(' "{{command}}"', () => list)}\n`)
    .replace("# {{condition}}", "task:\n        condition: service_completed_successfully");
}
