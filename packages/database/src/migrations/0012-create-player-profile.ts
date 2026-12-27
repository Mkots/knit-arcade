import { type Kysely, sql } from "kysely";

/** What players wear, their statistics and their places in tournaments. See specs/004-player-profile/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.player_profile (
      account_id uuid primary key,
      avatar_item_id uuid not null,
      frame_item_id uuid not null,
      background_item_id uuid not null,
      updated_at timestamptz(3) not null
    )`.execute(database);
  // Accounts from before this migration wear the starter set as well. Its identifiers never change.
  await sql`
    insert into platform.player_profile
    select id, '00000000-0000-7000-8015-000000000001', '00000000-0000-7000-8015-000000000004',
      '00000000-0000-7000-8015-000000000005', registered_at
    from platform.account where closed_at is null`.execute(database);

  await sql`
    create table platform.player_game_statistics (
      account_id uuid not null references platform.player_profile on delete cascade,
      game_id text not null,
      sessions integer not null check (sessions > 0),
      best_score integer not null check (best_score >= 0),
      best_performance integer not null check (best_performance between 0 and 1000),
      primary key (account_id, game_id)
    )`.execute(database);

  // Makes a repeated event and a rebuild harmless.
  await sql`
    create table platform.player_counted_session (
      game_session_id uuid primary key,
      account_id uuid not null references platform.player_profile on delete cascade
    )`.execute(database);
  await sql`create index on platform.player_counted_session (account_id)`.execute(database);

  await sql`
    create table platform.player_tournament_result (
      account_id uuid not null references platform.player_profile on delete cascade,
      tournament_id uuid not null,
      name jsonb not null check (name ? 'en'),
      game_ids text[] not null check (cardinality(game_ids) between 1 and 3),
      place integer not null check (place >= 1),
      participants integer not null check (participants >= 1),
      ended_at timestamptz(3) not null,
      primary key (account_id, tournament_id),
      constraint player_tournament_result_place check (place <= participants)
    )`.execute(database);
  await sql`
    create index on platform.player_tournament_result (account_id, ended_at desc, tournament_id)
  `.execute(database);
}
