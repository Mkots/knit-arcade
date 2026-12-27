import { insertImage, readDefinition } from "./inventory.ts";
import type { Pier } from "./pier.ts";
import { requireDisk } from "./preflight.ts";
import { Refusal } from "./refusal.ts";
import { applyDefinition, attempt, updateStack } from "./update-stack.ts";

const JOBS = "knit-arcade-jobs";
const BACKUP = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/;
/** In the order in which they have to start again. The migrations bring an older schema up to date. */
const MIGRATIONS = "knit-arcade-migrations";
const API = "knit-arcade-api";
const STOPPED = ["knit-arcade-errors", MIGRATIONS, API];

/** Nobody knows whether the task still runs, so nothing may use the data yet. */
class LostTaskError extends Error {
  override name = "LostTaskError";
}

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

/** Asks for the report about real visits, and returns it as the job wrote it. */
export function readVisits(pier: Pier): Promise<string> {
  return runTask(pier, ["web-vitals"]);
}

/** Restores a backup into nothing but the container of the job, and for production also into the running platform. */
export async function restore({ pier, backup, target }: RestoreOptions): Promise<string> {
  if (!BACKUP.test(backup)) throw new Refusal(`${backup} is not the name of a backup`);
  await requireDisk(pier);
  // A backup that cannot be restored is refused while everything still runs.
  const checked = await runTask(pier, ["restore", backup, "isolated"]);
  if (target === "isolated") return checked;

  return runAlone(pier, () => runTask(pier, ["restore", backup, "production"]));
}

/** Stops what writes the data, and starts all of it again, also if stopping or the action failed. */
async function runAlone(pier: Pier, action: () => Promise<string>): Promise<string> {
  const found = await Promise.all(STOPPED.map((name) => pier.findStack(name)));
  const stacks = found.filter((stack) => stack !== undefined);
  const placeholder = await readDefinition("placeholder.yaml");
  const failures: string[] = [];
  let output = "";
  try {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the API has to stop before its database changes
    for (const { id } of stacks.toReversed()) await pier.replaceStack(id, placeholder);
    output = await action();
  } catch (error) {
    if (error instanceof LostTaskError) throw error;
    failures.push(error instanceof Error ? error.message : String(error));
  }
  failures.push(...(await startAgain(pier, stacks)));
  if (failures.length > 0) throw new Error(failures.join("\n"));
  return output;
}

type Stacks = readonly { readonly id: string; readonly name: string; readonly yaml: string }[];

/** Tries every stack, and returns what could not be started. */
async function startAgain(pier: Pier, stacks: Stacks): Promise<string[]> {
  const failed = new Map<string, string>();
  for (const { id, name, yaml } of stacks) {
    if (name === API && failed.has(MIGRATIONS)) {
      failed.set(name, "stays stopped, because its schema is not current");
      continue;
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other, because the order matters
    const failure = await attempt(() => applyDefinition(pier, id, yaml));
    if (failure !== undefined) failed.set(name, failure);
  }
  return [...failed].map(([name, failure]) => `${name}: ${failure}`);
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
  const update = await updateStack(pier, JOBS, addTask(jobs, task, command), {
    explain: readOutput,
  });
  if (update.status === "unknown") throw new LostTaskError(update.reason);
  if ("reason" in update) throw new Error(update.reason);
  const output = await readOutput();
  // The definition from before has the task, which would run a second time.
  const removal = await updateStack(pier, JOBS, jobs, { canReturn: false });
  if ("reason" in removal) throw new Error(`The task ended, but: ${removal.reason}`);
  return output;
}

/** Adds the service to the stack of the jobs, and lets the stack wait until it ended. */
export function addTask(jobs: string, task: string, command: readonly string[]): string {
  const complete = task.slice(task.indexOf("  task:\n"));
  const isRestoration = command.at(-1) === "production";
  const service = isRestoration
    ? complete
    : complete.replaceAll(/^ {6}(# Restoring|RESTORE_).*\n/gm, "");
  const list = ["node", "/app/main.mjs", ...command].map((word) => `\n      - ${word}`).join("");
  // Functions, because `$` has a meaning in a replacement text.
  return jobs
    .replace("  # {{task}}\n", () => `${service.replace(' "{{command}}"', () => list)}\n`)
    .replace("# {{condition}}", "task:\n        condition: service_completed_successfully");
}
