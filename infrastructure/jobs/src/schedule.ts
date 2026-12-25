import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";

import { z } from "zod";

import { createBackup } from "./backup.ts";
import { listBackups, readTime } from "./names.ts";
import type { Settings } from "./settings.ts";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const TIME_OF_DAY = 2 * HOUR + 15 * 60_000;
const MAXIMUM_AGE = 26 * HOUR;
const STATE = join(tmpdir(), "state.json");

const stateSchema = z.object({
  latest: z.string().nullable(),
  failure: z.string().nullable(),
  copied: z.boolean(),
});
type State = z.infer<typeof stateSchema>;

/** The next 02:15 UTC after the latest backup, or now if that is over. */
// [impl:production-infrastructure/fr-033#1]
export function findNextRun(latest: string | undefined, now: Date): Date {
  if (latest === undefined) return now;
  const time = readTime(latest).getTime();
  const next = Math.floor((time - TIME_OF_DAY) / DAY + 1) * DAY + TIME_OF_DAY;
  return new Date(Math.max(next, now.getTime()));
}

/** Returns why the backups are not healthy, and `undefined` if they are. */
export function describeProblem({ latest, failure }: State, now: Date): string | undefined {
  if (failure !== null) return `The latest backup failed: ${failure}`;
  if (latest === null) return "There is no backup";
  if (now.getTime() - readTime(latest).getTime() <= MAXIMUM_AGE) return undefined;
  return `The latest backup is from ${readTime(latest).toISOString()}`;
}

/** Makes a backup every day, for as long as the container runs. */
export async function runSchedule(settings: Settings): Promise<never> {
  let failed = false;
  while (true) {
    /* oxlint-disable eslint/no-await-in-loop -- this is a clock */
    failed = !(await runWhenDue(settings, failed));
    /* oxlint-enable eslint/no-await-in-loop */
  }
}

async function runWhenDue(settings: Settings, failed: boolean): Promise<boolean> {
  const copied = settings.copy !== undefined;
  let latest: string | null = null;
  try {
    latest = (await listBackups(settings.backups)).at(-1) ?? null;
    if (!failed) {
      await record({ latest, failure: null, copied });
      await setTimeout(findNextRun(latest ?? undefined, new Date()).getTime() - Date.now());
    }
    latest = await createBackup(settings);
    await record({ latest, failure: null, copied });
    return true;
  } catch (error) {
    const failure = error instanceof Error ? error.message : String(error);
    await record({ latest, failure, copied });
    await setTimeout(HOUR);
    return false;
  }
}

/** The health check reads the file, and the status reads the log. */
async function record(state: State): Promise<void> {
  await writeFile(STATE, JSON.stringify(state));
  console.log(JSON.stringify(state));
}

export async function readProblem(): Promise<string | undefined> {
  const content = await readFile(STATE, "utf8");
  return describeProblem(stateSchema.parse(JSON.parse(content)), new Date());
}
