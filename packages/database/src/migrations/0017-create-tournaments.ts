import { type Kysely, sql } from "kysely";

/** Tournaments, their entries, the attempts that count and the final places. See specs/021-tournaments/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await createTournament(database);
  await createRecords(database);
  await refuseChanges(database);
}

async function createTournament(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.tournament (
      id uuid primary key,
      definition jsonb not null check (definition -> 'name' ? 'en'),
      kind text not null check (kind in ('daily', 'weekly', 'free')),
      entry_beads integer not null check (entry_beads in (50, 100, 200)),
      starts_at timestamptz(3) not null,
      ends_at timestamptz(3) not null,
      state text not null check (state in ('open', 'closing', 'finalized', 'cancelled')),
      cancel_reason text check (cancel_reason in ('too_few_participants', 'administrator')),
      closed_at timestamptz(3),
      accepted_at timestamptz(3) not null,
      constraint tournament_window check (ends_at > starts_at),
      constraint tournament_cancellation check ((cancel_reason is not null) = (state = 'cancelled')),
      constraint tournament_end check ((closed_at is not null) = (state in ('finalized', 'cancelled')))
    )`.execute(database);
  await sql`create index on platform.tournament (state, ends_at)`.execute(database);
  await sql`create index on platform.tournament (state, starts_at)`.execute(database);

  await sql`
    create table platform.tournament_game (
      tournament_id uuid not null references platform.tournament,
      game_id text not null,
      position smallint not null check (position between 1 and 3),
      primary key (tournament_id, game_id),
      unique (tournament_id, position)
    )`.execute(database);
  await sql`create index on platform.tournament_game (game_id)`.execute(database);
}

async function createRecords(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.tournament_entry (
      id uuid primary key,
      tournament_id uuid not null references platform.tournament,
      account_id uuid not null,
      paid_beads integer not null check (paid_beads > 0),
      entered_at timestamptz(3) not null,
      operation_key uuid not null,
      unique (tournament_id, account_id),
      unique (account_id, operation_key)
    )`.execute(database);

  // A session counts once, only with an entry, and only in a game of the tournament.
  await sql`
    create table platform.tournament_attempt (
      game_session_id uuid primary key,
      tournament_id uuid not null,
      account_id uuid not null,
      game_id text not null,
      charged_at timestamptz(3) not null,
      performance integer not null check (performance between 0 and 1000),
      foreign key (tournament_id, account_id)
        references platform.tournament_entry (tournament_id, account_id),
      foreign key (tournament_id, game_id) references platform.tournament_game
    )`.execute(database);
  await sql`
    create index on platform.tournament_attempt (tournament_id, account_id)
    include (performance, charged_at)`.execute(database);

  await sql`
    create table platform.tournament_result (
      tournament_id uuid not null,
      account_id uuid not null,
      place integer not null check (place > 0),
      score integer not null check (score >= 0),
      attempts integer not null check (attempts > 0),
      prize_beads integer not null,
      primary key (tournament_id, account_id),
      unique (tournament_id, place),
      foreign key (tournament_id, account_id)
        references platform.tournament_entry (tournament_id, account_id),
      constraint tournament_result_prize check (
        case when place <= 3 then prize_beads > 0 else prize_beads = 0 end
      )
    )`.execute(database);
}

/** Entries, attempts and places explain movements of value, so whatever is recorded stays as it is. */
async function refuseChanges(database: Kysely<unknown>): Promise<void> {
  await sql`
    create function platform.refuse_tournament_change() returns trigger
    language plpgsql as $$
    begin
      raise exception '% refuses to % recorded rows', tg_table_name, lower(tg_op)
        using errcode = 'restrict_violation';
    end
    $$`.execute(database);
  for (const table of ["tournament_entry", "tournament_attempt", "tournament_result"]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one connection runs them one after the other
    await sql`
      create trigger tournament_record_is_final
      before update or delete or truncate on ${sql.table(`platform.${table}`)}
      for each statement execute function platform.refuse_tournament_change()`.execute(database);
  }
  // Production grants these rights on every new table by default. The role is missing in development and in tests.
  await sql`
    do $$
    begin
      if exists (select from pg_roles where rolname = 'knit_api') then
        revoke update, delete, truncate
          on platform.tournament_entry, platform.tournament_attempt, platform.tournament_result
          from knit_api;
      end if;
    end
    $$`.execute(database);
}
