import { type Kysely, sql } from "kysely";

/** XP and levels of the players of a season, and the items of their levels. See specs/011-progression/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.season_progress (
      account_id uuid not null references platform.account (id),
      season_id text not null check (season_id ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      xp integer not null check (xp >= 1),
      xp_reached_at timestamptz(3) not null,
      primary key (account_id, season_id)
    )`.execute(database);
  // The order of the ranking of a season.
  await sql`
    create index season_progress_order on platform.season_progress
      (season_id, xp desc, xp_reached_at, account_id)`.execute(database);

  // The primary key is what makes a source count once.
  await sql`
    create table platform.xp_award (
      account_id uuid not null references platform.account (id),
      source text not null check (source in (
        'session', 'active_day', 'quest', 'achievement_tier', 'tournament_participation', 'tournament_place'
      )),
      source_id text not null check (char_length(source_id) between 1 and 200),
      season_id text not null check (season_id ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      base_xp integer not null check (base_xp >= 1),
      booster_permille integer not null check (booster_permille >= 1000),
      xp integer not null,
      season_xp integer not null check (season_xp >= xp),
      occurred_at timestamptz(3) not null,
      awarded_at timestamptz(3) not null,
      primary key (account_id, source, source_id),
      constraint xp_award_booster check (booster_permille = 1000 or source = 'session'),
      constraint xp_award_xp check (xp = base_xp::bigint * booster_permille / 1000)
    )`.execute(database);
  await sql`
    create index xp_award_season on platform.xp_award (account_id, season_id)`.execute(database);

  await sql`
    create table platform.level_reward (
      account_id uuid not null,
      season_id text not null,
      level smallint not null check (level between 2 and 60),
      award_source text not null,
      award_source_id text not null,
      item_id uuid,
      item_compensated boolean not null,
      granted_at timestamptz(3) not null,
      primary key (account_id, season_id, level),
      foreign key (account_id, award_source, award_source_id) references platform.xp_award,
      constraint level_reward_item check ((item_id is not null) = (level % 5 = 0)),
      constraint level_reward_compensation check (item_id is not null or not item_compensated)
    )`.execute(database);
  await sql`
    create index level_reward_award on platform.level_reward
      (account_id, award_source, award_source_id)`.execute(database);

  await sql`
    create table platform.level_track (
      id uuid primary key,
      version integer not null check (version > 0),
      title text not null check (char_length(title) between 1 and 80),
      items jsonb not null check (jsonb_typeof(items) = 'array'),
      accepted_at timestamptz(3) not null
    )`.execute(database);
}
