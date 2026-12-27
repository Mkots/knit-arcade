import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";

import { toDay } from "../../utc-day.ts";

const KEPT_MS = 90 * 24 * 60 * 60 * 1000;

/** Deletes the counts of days that are more than 90 days ago. */
export async function deleteOldCounts(database: Database, now: Date): Promise<number> {
  const firstKept = toDay(new Date(now.getTime() - KEPT_MS));
  const { numDeletedRows } = await database
    .deleteFrom("platform.web_vital_count")
    .where("day", "<", sql<Date>`${firstKept}::date`)
    .executeTakeFirstOrThrow();
  return Number(numDeletedRows);
}
