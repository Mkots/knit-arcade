import { type Kysely, sql } from "kysely";

/** Seasons, their definitions and the results of the players. See specs/026-seasons/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.season (
      id char(7) primary key check (id ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      starts_at timestamptz(3) not null unique,
      ends_at timestamptz(3) not null check (ends_at > starts_at),
      finalized_at timestamptz(3) check (finalized_at >= ends_at),
      waiting_for text check (waiting_for in ('sessions', 'tournaments', 'events', 'closing')),
      alarmed_at timestamptz(3)
    )`.execute(database);

  await sql`
    create table platform.season_definition (
      season_id char(7) primary key references platform.season,
      document_id uuid not null unique,
      version integer not null check (version > 0),
      name jsonb not null check (jsonb_typeof(name) = 'object'),
      description jsonb check (jsonb_typeof(description) = 'object'),
      theme text not null check (theme in ('classic', 'spring', 'summer', 'autumn', 'winter')),
      level_track_id uuid,
      accepted_at timestamptz(3) not null
    )`.execute(database);

  await sql`
    create table platform.season_result (
      season_id char(7) not null references platform.season,
      account_id uuid not null,
      level smallint not null check (level between 1 and 60),
      xp integer not null check (xp >= 1),
      place integer check (place >= 1),
      primary key (season_id, account_id),
      unique (season_id, place)
    )`.execute(database);
  // For the past seasons of a player.
  await sql`
    create index on platform.season_result (account_id, season_id desc)`.execute(database);
  await protectResults(database);
}

/** Results only appear before the finalization, and afterwards they can only disappear with their account. */
// [impl:seasons/fr-010#1]
async function protectResults(database: Kysely<unknown>): Promise<void> {
  await sql`
    create function platform.refuse_change_of_season_result() returns trigger
    language plpgsql as $$
    begin
      if tg_op = 'INSERT' and not exists (
        select from platform.season where id = new.season_id and finalized_at is not null
      ) then
        return new;
      end if;
      raise exception 'The results of the season % are final', new.season_id
        using errcode = 'restrict_violation';
    end
    $$`.execute(database);
  await sql`
    create trigger season_result_is_final before insert or update on platform.season_result
    for each row execute function platform.refuse_change_of_season_result()`.execute(database);
}
