import { type Kysely, sql } from "kysely";

/** The best scores of a season, and which seasons have those from before. See specs/016-leaderboards/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.game_best_score (
      season_id text not null check (season_id ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      game_id text not null,
      account_id uuid not null references platform.account (id),
      score integer not null check (score >= 1),
      settled_at timestamptz(3) not null,
      game_session_id uuid not null,
      primary key (season_id, game_id, account_id)
    )`.execute(database);
  // The order of the ranking of a game.
  await sql`
    create index game_best_score_order on platform.game_best_score
      (season_id, game_id, score desc, settled_at, account_id)`.execute(database);
  // For the export and the deletion of an account.
  await sql`
    create index game_best_score_account on platform.game_best_score (account_id)`.execute(
    database,
  );

  await sql`
    create table platform.game_ranking_fill (
      season_id text primary key check (season_id ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      completed_at timestamptz(3) not null
    )`.execute(database);
}
