import { type Kysely, sql } from "kysely";

/** Every grant of stitches for play, and the corrections after a season. See specs/009-loyalty/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  // The unique constraint is what makes a grant unique for its cause.
  await sql`
    create table platform.loyalty_grant (
      id uuid primary key,
      account_id uuid not null,
      cause text not null check (cause in ('session', 'active_day', 'tournament_entry')),
      cause_id text not null check (char_length(cause_id) between 1 and 120),
      reference_id uuid not null,
      season_id char(7) not null check (season_id ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      decided_at timestamptz(3) not null,
      base integer not null check (base > 0),
      multiplier integer not null check (multiplier between 1000 and 1500),
      booster integer not null check (booster in (1000, 1500)),
      amount integer not null check (amount > 0),
      provisional boolean not null,
      final_multiplier integer check (final_multiplier between 1000 and 1500),
      correction integer check (correction >= 0),
      created_at timestamptz(3) not null,
      unique (account_id, cause, cause_id),
      constraint loyalty_grant_booster check (cause = 'session' or booster = 1000),
      constraint loyalty_grant_provisional check (
        not provisional or (multiplier = 1000 and final_multiplier is null)
      ),
      constraint loyalty_grant_correction check ((final_multiplier is null) = (correction is null))
    )`.execute(database);
  await sql`
    create index loyalty_grant_list on platform.loyalty_grant (account_id, id desc)
  `.execute(database);
  await sql`
    create index loyalty_grant_provisional on platform.loyalty_grant (season_id, account_id)
    where provisional`.execute(database);

  await sql`
    create table platform.loyalty_correction_run (
      season_id char(7) primary key check (season_id ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      finalized_at timestamptz(3) not null,
      completed_at timestamptz(3)
    )`.execute(database);
}
