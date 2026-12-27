import { randomUUID } from "node:crypto";

import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";

const HOUR_MS = 60 * 60 * 1000;
const COMPETITORS = 99;
const ENTRY_BEADS = 100;

/** Three tournaments, which the platform only accepts before they begin. */
export const describeTournaments = (gameIds: readonly string[], picture: object) =>
  Array.from({ length: 3 }, (_, index) => ({
    name: { en: `Tournament ${index + 1}` },
    description: { en: "Every stitch counts, and the best attempt of each game stays." },
    picture,
    kind: "free",
    gameIds,
    startsAt: new Date(Date.now() + HOUR_MS).toISOString(),
    endsAt: new Date(Date.now() + 49 * HOUR_MS).toISOString(),
    entryBeads: ENTRY_BEADS,
  }));

/**
 * Lets all tournaments begin, and fills one of them and the running season with this player and 99 others, so that both
 * lists have as many places as they show.
 */
export async function fillCompetition(
  database: Database,
  { accountId, gameId }: { readonly accountId: string; readonly gameId: string },
): Promise<string> {
  const startedAt = new Date(Date.now() - 2 * HOUR_MS);
  const tournaments = await database
    .updateTable("platform.tournament")
    .set({
      starts_at: startedAt,
      definition: sql`jsonb_set(definition::jsonb, '{startsAt}', ${JSON.stringify(startedAt)}::jsonb)`,
    })
    .returning("id")
    .execute();
  const [tournament] = tournaments;
  if (tournament === undefined) throw new Error("There is no tournament");

  const others = Array.from({ length: COMPETITORS }, (_, index) => ({
    id: randomUUID(),
    nickname: `Knitter${String(index + 1).padStart(3, "0")}`,
  }));
  await database
    .insertInto("platform.account")
    .values(
      others.map(({ id, nickname }) => ({
        id,
        nickname,
        nickname_key: nickname.toLowerCase(),
        email: `${nickname}@example.com`,
        email_key: `${nickname.toLowerCase()}@example.com`,
        password_hash: "nobody signs in with it",
        registered_at: startedAt,
      })),
    )
    .execute();
  const players = [accountId, ...others.map(({ id }) => id)];
  const playedAt = new Date(Date.now() - HOUR_MS);
  await database
    .insertInto("platform.tournament_entry")
    .values(
      players.map((id) => ({
        id: randomUUID(),
        account_id: id,
        tournament_id: tournament.id,
        entered_at: startedAt,
        operation_key: randomUUID(),
        paid_beads: ENTRY_BEADS,
      })),
    )
    .execute();
  await database
    .insertInto("platform.tournament_attempt")
    .values(
      players.map((id, index) => ({
        game_session_id: randomUUID(),
        account_id: id,
        tournament_id: tournament.id,
        game_id: gameId,
        charged_at: playedAt,
        performance: 900 - 5 * index,
      })),
    )
    .execute();
  const season = await database
    .selectFrom("platform.season")
    .select("id")
    .where("starts_at", "<=", playedAt)
    .where("ends_at", ">", new Date())
    .executeTakeFirstOrThrow();
  await database
    .insertInto("platform.season_progress")
    .values(
      players.map((id, index) => ({
        account_id: id,
        season_id: season.id,
        xp: 5000 - 40 * index,
        xp_reached_at: playedAt,
      })),
    )
    .onConflict((conflict) =>
      conflict
        .columns(["account_id", "season_id"])
        .doUpdateSet((row) => ({ xp: row.ref("excluded.xp") })),
    )
    .execute();
  return tournament.id;
}
