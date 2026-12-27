import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";
import type { Logger } from "pino";

import { repeatHourly } from "../../repeat-hourly.ts";
import { hasPendingEvents } from "../outbox/index.ts";
import { seasonOf } from "../seasons/index.ts";

const KEPT_MS = 62 * 24 * 60 * 60 * 1000;
const GROUP = 1000;

interface RemovalOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/** Removes values and marks of seasons and windows that ended more than 62 days ago. Tiers stay as long as the account. */
export async function removeOldProgress({
  database,
  clock,
}: Omit<RemovalOptions, "logger">): Promise<{ readonly removed: number }> {
  const limit = new Date(clock().getTime() - KEPT_MS);
  // A cause from before that waits for its delivery still needs the values.
  const isWaiting = await database
    .transaction()
    .execute((tx) => hasPendingEvents(tx, { occurredBefore: limit }));
  if (isWaiting) return { removed: 0 };
  let removed = 0;
  for (const table of ["platform.achievement_progress", "platform.achievement_mark"]) {
    let last: number;
    do {
      // Small groups, so that nobody waits long for a player whose rows are among them.
      // oxlint-disable-next-line eslint/no-await-in-loop -- one group after the other
      const { numAffectedRows } = await sql`
        delete from ${sql.table(table)} where ctid in (
          select old.ctid from ${sql.table(table)} as old
          join platform.achievement_definition as definition on definition.id = old.achievement_id
          where (definition.period = 'season' and old.period_key < ${seasonOf(limit)})
            or (definition.period = 'window' and definition.ends_at < ${limit})
          limit ${GROUP}
        )`.execute(database);
      last = Number(numAffectedRows ?? 0);
      removed += last;
    } while (last === GROUP);
  }
  return { removed };
}

export function startRemoval(options: RemovalOptions): { readonly stop: () => Promise<void> } {
  return repeatHourly(() => removeOldProgress(options), {
    logger: options.logger,
    done: "old progress of achievements removed",
    failed: "old progress of achievements not removed",
  });
}
