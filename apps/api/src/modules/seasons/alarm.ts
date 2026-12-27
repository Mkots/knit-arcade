import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { Obstacle } from "./conditions.ts";

const HOUR_MS = 60 * 60 * 1000;

export interface AlarmOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
}

interface Waiting {
  readonly season: { readonly id: string; readonly endsAt: Date };
  readonly waitingFor: Obstacle;
  /** Why the closing itself failed. */
  readonly cause?: unknown;
}

interface Alarms {
  readonly endsAt: Date;
  readonly alarmedAt: Date | null;
}

/** One hour after the end of a season, and then every hour. */
function isAlarmDue({ endsAt, alarmedAt }: Alarms, now: Date): boolean {
  const last = alarmedAt ?? endsAt;
  return now.getTime() - last.getTime() >= HOUR_MS;
}

/** Stores what an ended season waits for, and calls for a person if that takes too long. */
// [impl:seasons/fr-014#1]
export async function noteWaiting(
  { database, clock, logger, reportError }: AlarmOptions,
  { season: { id, endsAt }, waitingFor, cause }: Waiting,
): Promise<void> {
  await database.transaction().execute(async (tx) => {
    const season = await tx
      .selectFrom("platform.season")
      .select(["waiting_for", "alarmed_at"])
      .where("id", "=", id)
      .where("finalized_at", "is", null)
      .executeTakeFirst();
    if (season === undefined) return;
    const now = clock();
    const isDue = isAlarmDue({ endsAt, alarmedAt: season.alarmed_at }, now);
    // A change would hold up grants of the next season for a moment, so there is none without a reason.
    if (!isDue && season.waiting_for === waitingFor) return;
    await tx
      .updateTable("platform.season")
      .set({ waiting_for: waitingFor, ...(isDue && { alarmed_at: now }) })
      .where("id", "=", id)
      .execute();
    if (!isDue) return;
    // Before the commit, because an alarm that comes twice is better than one that is lost.
    const waitedMs = now.getTime() - endsAt.getTime();
    logger.error({ season: id, waitedMs, waitingFor }, "season close overdue");
    const minutes = Math.floor(waitedMs / 60_000);
    const message = `The season ${id} waits for ${waitingFor} since ${minutes} minutes`;
    reportError(new Error(message, { cause }), `season-${id}`);
  });
}
