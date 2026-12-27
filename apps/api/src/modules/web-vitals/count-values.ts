import { findRange, type VitalsMessage } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";

import { toDay } from "../../utc-day.ts";

/** Adds each value of a visit to the count of its range. Nothing else of the message is kept. */
// [impl:platform-quality/fr-015#1]
export async function countValues(
  database: Database,
  { pageType, device, metrics }: VitalsMessage,
  now: Date,
): Promise<void> {
  const day = toDay(now);
  const rows = metrics
    // In the order of the primary key, so that two messages never wait for each other in a circle.
    .toSorted((one, other) => (one.name < other.name ? -1 : 1))
    .map(({ name, value }) => ({
      day,
      page_type: pageType,
      device,
      metric: name,
      bucket: findRange(name, value),
      count: 1,
    }));
  await database
    .insertInto("platform.web_vital_count")
    .values(rows)
    .onConflict((conflict) =>
      conflict
        .columns(["day", "page_type", "device", "metric", "bucket"])
        .doUpdateSet({ count: sql`platform.web_vital_count.count + 1` }),
    )
    .execute();
}
