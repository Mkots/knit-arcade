import { listBackups, listIncomplete, readTime } from "./names.ts";
import type { Storage } from "./storage.ts";

const DAY = 24 * 60 * 60_000;
const RECENT = 2 * DAY;

/** Selects what may be removed: all that is neither recent nor the newest one of a day, a week or a month to keep. */
// [impl:production-infrastructure/fr-032#1]
export function selectExpired(names: readonly string[], now: Date): string[] {
  const newestFirst = names.toSorted().toReversed();
  const kept = new Set([
    ...newestFirst.filter((name) => now.getTime() - readTime(name).getTime() < RECENT),
    ...selectNewest(newestFirst, 7, (time) => time.toISOString().slice(0, 10)),
    ...selectNewest(newestFirst, 4, readWeek),
    ...selectNewest(newestFirst, 3, (time) => time.toISOString().slice(0, 7)),
  ]);
  return newestFirst.filter((name) => !kept.has(name));
}

/** The newest one of each of the latest periods that have one. */
function selectNewest(
  newestFirst: readonly string[],
  count: number,
  readPeriod: (time: Date) => string,
): string[] {
  const periods = new Map<string, string>();
  for (const name of newestFirst) {
    const period = readPeriod(readTime(name));
    if (!periods.has(period)) periods.set(period, name);
  }
  return [...periods.values()].slice(0, count);
}

/** Two times are in the same ISO week if they have the same Monday. */
function readWeek(time: Date): string {
  const sinceMonday = (time.getUTCDay() + 6) % 7;
  return new Date(time.getTime() - sinceMonday * DAY).toISOString().slice(0, 10);
}

/** Tries to remove every expired backup, and reports those that are still there. */
export async function enforceRetention(storage: Storage, now: Date): Promise<string[]> {
  const removed: string[] = [];
  const failures: string[] = [];
  // A young one without a manifest can belong to a backup that is made now.
  const isOld = (name: string) => now.getTime() - readTime(name).getTime() >= RECENT;
  const incomplete = (await listIncomplete(storage)).filter(isOld);
  for (const name of [...selectExpired(await listBackups(storage), now), ...incomplete]) {
    try {
      // Without its manifest it is no backup any more, so a half removed one is never restored.
      /* oxlint-disable eslint/no-await-in-loop -- a problem of the storage should not hit all of them at once */
      await storage.remove(`backups/${name}/manifest.json`);
      await storage.remove(`backups/${name}/`);
      /* oxlint-enable eslint/no-await-in-loop */
      removed.push(name);
    } catch (error) {
      failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length > 0) {
    throw new Error(`Old backups could not be removed\n${failures.join("\n")}`);
  }
  return removed;
}
