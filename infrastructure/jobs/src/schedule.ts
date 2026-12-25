import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";

import { z } from "zod";

import { createBackup, maintainBackups } from "./backup.ts";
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
export function findNextRun(latest: string | undefined, now: Date): Date {
  if (latest === undefined) return now;
  const time = readTime(latest).getTime();
  const next = Math.floor((time - TIME_OF_DAY) / DAY + 1) * DAY + TIME_OF_DAY;
  return new Date(Math.max(next, now.getTime()));
}

/** Returns why the backups are not healthy, and `undefined` if they are. */
// [impl:production-infrastructure/fr-033#1]
export function describeProblem({ latest, failure }: State, now: Date): string | undefined {
  if (failure !== null) return `The latest backup failed: ${failure}`;
  if (latest === null) return "There is no backup";
  if (now.getTime() - readTime(latest).getTime() <= MAXIMUM_AGE) return undefined;
  return `The latest backup is from ${readTime(latest).toISOString()}`;
}

/** Makes a backup every day, for as long as the container runs. */
export async function runSchedule(settings: Settings): Promise<never> {
  while (true) {
    /* oxlint-disable eslint/no-await-in-loop -- this is a clock */
    await setTimeout(await runWhenDue(settings));
    /* oxlint-enable eslint/no-await-in-loop */
  }
}

/** Does what is due and what failed before, and returns how long to wait for the next time. */
async function runWhenDue(settings: Settings): Promise<number> {
  const copied = settings.copy !== undefined;
  let latest: string | undefined;
  try {
    latest = (await listBackups(settings.backups)).at(-1);
    const now = new Date();
    if (latest === undefined || findNextRun(latest, now) <= now)
      latest = await createBackup(settings);
    await maintainBackups(settings, latest);
    await record({ latest, failure: null, copied });
    return Math.max(findNextRun(latest, new Date()).getTime() - Date.now(), 1000);
  } catch (error) {
    const failure = error instanceof Error ? error.message : String(error);
    await record({ latest: latest ?? null, failure, copied });
    return HOUR;
  }
}

/** Makes a backup on demand. The health check of the schedule reads its result, because both have the same volume. */
export async function backUpNow(settings: Settings): Promise<string> {
  const copied = settings.copy !== undefined;
  try {
    const latest = await createBackup(settings);
    await maintainBackups(settings, latest);
    await writeState({ latest, failure: null, copied });
    return latest;
  } catch (error) {
    const failure = error instanceof Error ? error.message : String(error);
    await writeState({ latest: null, failure, copied });
    throw error;
  }
}

const writeState = (state: State) => writeFile(STATE, JSON.stringify(state));

/** The health check reads the file, and the status reads the log. */
async function record(state: State): Promise<void> {
  await writeState(state);
  console.log(JSON.stringify(state));
}

export async function readProblem(): Promise<string | undefined> {
  const content = await readFile(STATE, "utf8");
  return describeProblem(stateSchema.parse(JSON.parse(content)), new Date());
}
