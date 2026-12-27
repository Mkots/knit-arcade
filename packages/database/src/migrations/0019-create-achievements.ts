import { type Kysely, sql } from "kysely";

/** Achievements with the progress and the tiers of players. See specs/012-achievements/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.achievement_definition (
      id uuid primary key,
      version integer not null check (version > 0),
      metric text not null check (metric in (
        'settled_sessions', 'best_performance', 'distinct_games', 'active_days', 'tournaments_entered',
        'tournaments_won', 'level_reached'
      )),
      game_id text,
      minimum_performance integer check (minimum_performance between 1 and 1000),
      period text not null check (period in ('permanent', 'season', 'window')),
      starts_at timestamptz(3),
      ends_at timestamptz(3),
      bronze integer not null,
      silver integer not null,
      gold integer not null,
      title jsonb not null check (title ? 'en'),
      description jsonb not null check (description ? 'en'),
      picture jsonb,
      sort_order integer not null default 0,
      counts_from timestamptz(3) not null,
      withdrawn_at timestamptz(3),
      updated_at timestamptz(3) not null,
      constraint achievement_definition_thresholds check (
        1 <= bronze and bronze < silver and silver < gold and gold <= 100000
      ),
      constraint achievement_definition_game check (
        game_id is null or metric in ('settled_sessions', 'best_performance')
      ),
      constraint achievement_definition_minimum check (
        minimum_performance is null or metric = 'distinct_games'
      ),
      constraint achievement_definition_window check (
        case when period = 'window'
          then starts_at is not null and ends_at is not null and starts_at < ends_at
          else starts_at is null and ends_at is null
        end
      )
    )`.execute(database);

  await sql`
    create table platform.achievement_progress (
      account_id uuid not null references platform.account (id),
      achievement_id uuid not null references platform.achievement_definition (id),
      period_key text not null check (period_key ~ '^(permanent|window|[0-9]{4}-(0[1-9]|1[0-2]))$'),
      value integer not null check (value >= 0),
      primary key (account_id, achievement_id, period_key)
    )`.execute(database);
  await sql`
    create table platform.achievement_mark (
      account_id uuid not null references platform.account (id),
      achievement_id uuid not null references platform.achievement_definition (id),
      period_key text not null check (period_key ~ '^(permanent|window|[0-9]{4}-(0[1-9]|1[0-2]))$'),
      mark text not null,
      primary key (account_id, achievement_id, period_key, mark)
    )`.execute(database);

  // The primary key is the last guard against a second reward.
  await sql`
    create table platform.achievement_tier (
      account_id uuid not null references platform.account (id),
      achievement_id uuid not null references platform.achievement_definition (id),
      period_key text not null check (period_key ~ '^(permanent|window|[0-9]{4}-(0[1-9]|1[0-2]))$'),
      tier text not null check (tier in ('bronze', 'silver', 'gold')),
      unlocked_at timestamptz(3) not null,
      game_session_id uuid,
      primary key (account_id, achievement_id, period_key, tier)
    )`.execute(database);
  await sql`
    create index achievement_tier_session on platform.achievement_tier
      (account_id, game_session_id)`.execute(database);
}
