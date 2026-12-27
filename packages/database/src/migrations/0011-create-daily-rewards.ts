import { type Kysely, sql } from "kysely";

/** Granted bundles, boosters, received days and the themes of months. See specs/014-daily-rewards/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  // The primary key is what makes a bundle unique for its cause.
  await sql`
    create table platform.reward_grant (
      id uuid not null unique,
      account_id uuid not null,
      source text not null check (source in ('calendar', 'quest', 'achievement', 'level')),
      source_key text not null check (char_length(source_key) between 1 and 120),
      beads integer not null check (beads >= 0),
      stitches integer not null check (stitches >= 0),
      boosters text[] not null check (boosters <@ array['xp', 'loyalty']),
      items jsonb not null check (jsonb_typeof(items) = 'array'),
      occurred_at timestamptz(3) not null,
      granted_at timestamptz(3) not null,
      primary key (account_id, source, source_key),
      constraint reward_grant_level check (source = 'level' or (beads = 0 and items = '[]')),
      constraint reward_grant_content check (
        beads > 0 or stitches > 0 or cardinality(boosters) > 0 or items <> '[]'
      )
    )`.execute(database);

  await sql`
    create table platform.booster (
      id uuid primary key,
      account_id uuid not null,
      kind text not null check (kind in ('xp', 'loyalty')),
      starts_at timestamptz(3) not null,
      ends_at timestamptz(3) not null,
      grant_id uuid not null references platform.reward_grant (id),
      unique (account_id, kind, starts_at),
      constraint booster_duration check (ends_at = starts_at + interval '24 hours')
    )`.execute(database);
  await sql`
    create index booster_end on platform.booster (account_id, kind, ends_at)`.execute(database);
  await sql`create index booster_grant on platform.booster (grant_id)`.execute(database);

  // The primary key makes claiming and buying back exclude each other.
  await sql`
    create table platform.calendar_day (
      account_id uuid not null,
      day date not null,
      way text not null check (way in ('claimed', 'bought_back')),
      price integer check (price > 0),
      operation_key uuid not null,
      received_at timestamptz(3) not null,
      grant_id uuid not null unique references platform.reward_grant (id),
      primary key (account_id, day),
      unique (account_id, operation_key),
      constraint calendar_day_price check ((price is not null) = (way = 'bought_back'))
    )`.execute(database);

  await sql`
    create table platform.calendar_theme (
      id uuid primary key,
      month text not null unique check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      version integer not null check (version > 0),
      document jsonb not null,
      accepted_at timestamptz(3) not null
    )`.execute(database);
}
