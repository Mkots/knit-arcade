import { type Kysely, sql } from "kysely";

/** One document of a game for each player. See specs/017-game-storage/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  // The database never looks into the content, so it is text.
  await sql`
    create table platform.saved_game (
      account_id uuid not null references platform.account,
      game_id text not null,
      revision integer not null check (revision > 0),
      format_version integer check (format_version between 1 and 1000000),
      content text check (octet_length(content) <= 65536),
      saved_at timestamptz(3),
      primary key (account_id, game_id),
      constraint saved_game_document check (
        num_nonnulls(format_version, content, saved_at) in (0, 3)
      )
    )`.execute(database);
}
