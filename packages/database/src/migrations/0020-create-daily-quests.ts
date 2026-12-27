import { type Kysely, sql } from "kysely";

/** The quests of each day of a player, and the texts of their kinds. See specs/013-daily-quests/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  // The primary key is what prevents a second set of quests for a day.
  await sql`
    create table platform.quest_day (
      account_id uuid not null references platform.account (id),
      day date not null,
      created_at timestamptz(3) not null,
      replacement_key uuid,
      replaced_quest_id uuid,
      new_quest_id uuid,
      primary key (account_id, day),
      unique (account_id, replacement_key),
      constraint quest_day_replacement check (
        num_nulls(replacement_key, replaced_quest_id, new_quest_id) in (0, 3)
      )
    )`.execute(database);
  // For the removal of old days.
  await sql`create index quest_day_age on platform.quest_day (day)`.execute(database);

  await sql`
    create table platform.quest (
      id uuid primary key,
      account_id uuid not null,
      day date not null,
      difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
      kind text not null check (kind in (
        'play_sessions', 'total_performance', 'reach_performance', 'favourite_game', 'rare_game', 'different_games'
      )),
      game_id text,
      target integer not null check (target >= 1),
      reason text not null check (reason in (
        'usual_day', 'usual_result', 'favourite_game', 'rarely_played', 'variety', 'first_steps'
      )),
      progress integer not null default 0,
      state text not null default 'open' check (state in ('open', 'completed', 'replaced', 'exchanged')),
      counts_from timestamptz(3) not null,
      completed_at timestamptz(3),
      completed_by uuid,
      foreign key (account_id, day) references platform.quest_day on delete cascade,
      constraint quest_progress check (progress between 0 and target),
      constraint quest_game check ((game_id is not null) = (
        kind in ('favourite_game', 'rare_game')
        or (kind = 'reach_performance' and reason <> 'first_steps')
      )),
      constraint quest_completion check (
        (completed_at is not null) = (state = 'completed')
        and (completed_by is not null) = (state = 'completed')
        and (state <> 'completed' or progress = target)
      )
    )`.execute(database);
  await sql`
    create unique index quest_current on platform.quest (account_id, day, difficulty)
      where state in ('open', 'completed')`.execute(database);
  await sql`create index quest_of_day on platform.quest (account_id, day)`.execute(database);
  // For the news of a session.
  await sql`
    create index quest_completed_by on platform.quest (account_id, completed_by)`.execute(database);

  await sql`
    create table platform.quest_template (
      kind text primary key,
      id uuid not null unique,
      version integer not null check (version > 0),
      enabled boolean not null,
      text jsonb not null check (text ? 'en'),
      updated_at timestamptz(3) not null
    )`.execute(database);
}
