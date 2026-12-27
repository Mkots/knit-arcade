import { type Kysely, sql } from "kysely";

/** Accounts, their sessions, links, emails and blocks. See specs/003-player-identity/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.account (
      id uuid primary key,
      email text check (char_length(email) <= 254),
      email_key text constraint account_email_key unique,
      email_confirmed_at timestamptz,
      nickname text check (char_length(nickname) <= 24),
      nickname_key text constraint account_nickname_key unique,
      password_hash text,
      registered_at timestamptz,
      closed_at timestamptz,
      constraint account_state check (
        case when closed_at is null
          then num_nulls(email, email_key, nickname, nickname_key, password_hash, registered_at) = 0
          else num_nonnulls(
            email, email_key, email_confirmed_at, nickname, nickname_key, password_hash, registered_at
          ) = 0
        end
      )
    )`.execute(database);

  await sql`
    create table platform.registration_key (
      key uuid primary key,
      account_id uuid references platform.account,
      created_at timestamptz not null
    )`.execute(database);
  await sql`create index on platform.registration_key (account_id)`.execute(database);

  await sql`
    create table platform.sign_in_session (
      token_hash bytea primary key check (octet_length(token_hash) = 32),
      account_id uuid not null references platform.account,
      started_at timestamptz not null,
      last_used_at timestamptz not null
    )`.execute(database);
  await sql`create index on platform.sign_in_session (account_id)`.execute(database);

  await sql`
    create table platform.email_change (
      account_id uuid primary key references platform.account,
      id uuid not null unique,
      email text not null check (char_length(email) <= 254),
      email_key text not null,
      requested_at timestamptz not null
    )`.execute(database);

  await sql`
    create table platform.email_link (
      token_hash bytea primary key check (octet_length(token_hash) = 32),
      account_id uuid not null references platform.account,
      purpose text not null check (purpose in ('reset', 'confirm', 'change')),
      email_key text not null,
      change_id uuid,
      created_at timestamptz not null,
      expires_at timestamptz not null,
      used_at timestamptz,
      check ((purpose = 'change') = (change_id is not null))
    )`.execute(database);
  await sql`create index on platform.email_link (account_id)`.execute(database);

  await sql`
    create table platform.email_message (
      id uuid primary key,
      account_id uuid references platform.account,
      kind text not null check (kind in ('confirm', 'reset', 'change', 'change_notice')),
      recipient text,
      change_id uuid,
      created_at timestamptz not null,
      give_up_at timestamptz not null,
      next_attempt_at timestamptz not null,
      attempts integer not null check (attempts >= 0),
      state text not null check (state in ('waiting', 'given_up')),
      check ((state = 'given_up') = (recipient is null)),
      check ((kind = 'change') = (change_id is not null))
    )`.execute(database);
  await sql`create index on platform.email_message (account_id)`.execute(database);
  await sql`
    create index on platform.email_message (next_attempt_at) where state = 'waiting'
  `.execute(database);

  await sql`
    create table platform.account_block (
      id uuid primary key,
      account_id uuid not null references platform.account,
      reason text not null check (char_length(reason) between 10 and 500),
      blocked_by text not null,
      starts_at timestamptz not null,
      ends_at timestamptz check (ends_at > starts_at),
      lifted_at timestamptz,
      lifted_by text,
      lift_reason text check (char_length(lift_reason) between 10 and 500),
      check ((lifted_by is null) = (lift_reason is null))
    )`.execute(database);
  await sql`create index on platform.account_block (account_id)`.execute(database);
  await sql`
    create unique index account_block_current on platform.account_block (account_id) where lifted_at is null
  `.execute(database);
}
