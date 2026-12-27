import type { Database, Transaction } from "@knit-arcade/database";

import { boundsOf, seasonAfter, seasonOf } from "./calendar.ts";

/**
 * Adds the missing rows from the last season that has begun to the one after the running season. An empty table starts with the
 * running one, which then is the first season of the platform. Nothing else has to happen at the start of a season, because its
 * identifier follows from the clock and everything of a season is stored under it.
 */
// [impl:seasons/fr-003#1]
// [impl:seasons/fr-004#1]
export async function ensureSeasons(database: Database | Transaction, now: Date): Promise<void> {
  const running = seasonOf(now);
  // A definition can have added a season far ahead.
  const known = await database
    .selectFrom("platform.season")
    .select((query) => query.fn.max("id").as("id"))
    .where("id", "<=", running)
    .executeTakeFirst();
  const last = seasonAfter(running);
  const seasonIds = [];
  for (let id = known?.id ?? running; id <= last; id = seasonAfter(id)) seasonIds.push(id);
  await database
    .insertInto("platform.season")
    .values(seasonIds.map(describeSeason))
    .onConflict((conflict) => conflict.doNothing())
    .execute();
}

/** The columns of a season that nobody closed yet. */
export function describeSeason(id: string) {
  const { startsAt, endsAt } = boundsOf(id);
  return { id, starts_at: startsAt, ends_at: endsAt };
}
