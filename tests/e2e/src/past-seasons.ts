import { boundsOf, seasonOf } from "@knit-arcade/api/seasons";
import type { Database } from "@knit-arcade/database";

interface PastSeason {
  readonly seasonId: string;
  /** Without it, the season is still being closed. */
  readonly result?: { readonly level: number; readonly xp: number; readonly place: number | null };
}

/** Lets the player take part in these seasons. The closing itself is no part of the tests of pages. */
export async function playSeasons(
  database: Database,
  email: string,
  seasons: readonly PastSeason[],
): Promise<void> {
  const { id } = await database
    .selectFrom("platform.account")
    .select("id")
    .where("email", "=", email)
    .executeTakeFirstOrThrow();
  for (const { seasonId, result } of seasons) {
    const { startsAt, endsAt } = boundsOf(seasonId);
    // oxlint-disable-next-line no-await-in-loop -- a season is final after its results
    await database
      .insertInto("platform.season")
      .values({ id: seasonId, starts_at: startsAt, ends_at: endsAt })
      .execute();
    if (result === undefined) continue;
    // oxlint-disable-next-line no-await-in-loop
    await database
      .insertInto("platform.season_result")
      .values({ season_id: seasonId, account_id: id, ...result })
      .execute();
    // oxlint-disable-next-line no-await-in-loop
    await database
      .updateTable("platform.season")
      .set({ finalized_at: endsAt })
      .where("id", "=", seasonId)
      .execute();
  }
}

/** The platform of the suite began with the running season, and other tests rely on it. */
export async function removePastSeasons(database: Database): Promise<void> {
  await database.deleteFrom("platform.season_result").execute();
  await database.deleteFrom("platform.season").where("id", "<", seasonOf(new Date())).execute();
}
