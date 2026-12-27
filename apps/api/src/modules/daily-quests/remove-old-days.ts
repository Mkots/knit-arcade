import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import { repeatHourly } from "../../repeat-hourly.ts";
import { toDay } from "../../utc-day.ts";
import { hasPendingEvents } from "../outbox/index.ts";
import { deleteDaysBefore } from "./store.ts";

const KEPT_MS = 35 * 24 * 60 * 60 * 1000;
const GROUP_SIZE = 1000;

interface RemovalOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/**
 * Removes days that are older than 35 days with their quests. A report from before their end that still waits would create such a day again, and
 * pay for its quests a second time. As long as there is one, everything stays.
 */
export async function removeOldDays({
  database,
  clock,
}: Pick<RemovalOptions, "database" | "clock">): Promise<{ days: number }> {
  const firstKept = toDay(new Date(clock().getTime() - KEPT_MS));
  const occurredBefore = new Date(`${firstKept}T00:00:00.000Z`);
  let days = 0;
  let removed: number;
  do {
    // One group after the other, so that no transaction is long.
    // oxlint-disable-next-line no-await-in-loop
    removed = await database.transaction().execute(async (tx) => {
      if (await hasPendingEvents(tx, { occurredBefore })) return 0;
      return deleteDaysBefore(tx, firstKept, GROUP_SIZE);
    });
    days += removed;
  } while (removed === GROUP_SIZE);
  return { days };
}

export function startRemoval(options: RemovalOptions): { readonly stop: () => Promise<void> } {
  return repeatHourly(() => removeOldDays(options), {
    logger: options.logger,
    done: "old quests removed",
    failed: "old quests not removed",
  });
}
