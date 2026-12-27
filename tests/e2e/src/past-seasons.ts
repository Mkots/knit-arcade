import { boundsOf, seasonOf } from "@knit-arcade/api/seasons";
import type { Database } from "@knit-arcade/database";

const UNCONSUMED = "e2e.unconsumed";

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
    // The API of the suite closes ended seasons by itself. It may only ever see a season that is final, or one
    // that still waits.
    // oxlint-disable-next-line no-await-in-loop -- one season after the other
    await database.transaction().execute(async (transaction) => {
      await transaction
        .insertInto("platform.season")
        .values({ id: seasonId, starts_at: startsAt, ends_at: endsAt })
        .execute();
      if (result === undefined) {
        await keepOpen(transaction, startsAt);
        return;
      }
      await transaction
        .insertInto("platform.season_result")
        .values({ season_id: seasonId, account_id: id, ...result })
        .execute();
      await transaction
        .updateTable("platform.season")
        .set({ finalized_at: endsAt })
        .where("id", "=", seasonId)
        .execute();
    });
  }
}

/** An event of the season that nobody consumes. The closing waits for it. */
async function keepOpen(database: Database, occurredAt: Date): Promise<void> {
  const { id, position } = await database
    .insertInto("platform.outbox_event")
    .values({
      id: crypto.randomUUID(),
      name: UNCONSUMED,
      version: 1,
      occurred_at: occurredAt,
      stored_at: occurredAt,
      payload: "{}",
    })
    .returning(["id", "position"])
    .executeTakeFirstOrThrow();
  await database
    .insertInto("platform.outbox_delivery")
    .values({
      event_id: id,
      consumer: UNCONSUMED,
      position,
      occurred_at: occurredAt,
      next_attempt_at: occurredAt,
    })
    .execute();
}

/** The platform of the suite began with the running season, and other tests rely on it. */
export async function removePastSeasons(database: Database): Promise<void> {
  await database.transaction().execute(async (transaction) => {
    await transaction.deleteFrom("platform.season_result").execute();
    await transaction
      .deleteFrom("platform.season")
      .where("id", "<", seasonOf(new Date()))
      .execute();
    await transaction.deleteFrom("platform.outbox_event").where("name", "=", UNCONSUMED).execute();
  });
}
