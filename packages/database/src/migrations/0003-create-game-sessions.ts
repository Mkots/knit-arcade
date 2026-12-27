import { type Kysely, sql } from "kysely";

/** Paid sessions, their continues and refused reports. See specs/007-game-sessions/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await createSession(database);
  await createIndexes(database);
  await protectEndedSessions(database);

  await sql`
    create table platform.game_session_continue (
      session_id uuid not null references platform.game_session,
      number smallint not null check (number in (1, 2)),
      purchase_key uuid not null,
      price integer not null check (price > 0),
      bought_at timestamptz(3) not null,
      state text not null check (state in ('bought', 'applied', 'returned')),
      primary key (session_id, number),
      unique (session_id, purchase_key)
    )`.execute(database);

  await sql`
    create table platform.game_session_report (
      id uuid primary key,
      session_id uuid not null references platform.game_session,
      kind text not null check (kind in ('start', 'lease', 'result', 'failure')),
      instance_id uuid,
      code text not null,
      body jsonb not null,
      received_at timestamptz(3) not null,
      unique nulls not distinct (session_id, kind, code, instance_id)
    )`.execute(database);
}

/** Each group of columns is complete or empty, as its state demands, so no half-finished session can exist. */
async function createSession(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.game_session (
      id uuid primary key,
      account_id uuid not null,
      start_key uuid not null,
      requested jsonb not null,
      game_id text not null,
      definition_version integer not null check (definition_version >= 0),
      module_id text not null,
      module_major integer not null check (module_major >= 0),
      max_score integer not null check (max_score >= 0),
      min_duration_seconds integer not null check (min_duration_seconds >= 0),
      tournament_id uuid,
      extra_attempt_of uuid references platform.game_session,
      stake integer not null check (stake in (10, 20, 50, 100)),
      state text not null
        check (state in ('charged', 'active', 'awaiting_continue', 'settled', 'refunded')),
      charged_at timestamptz(3) not null,

      started_at timestamptz(3),
      instance_id uuid,
      module_version text,
      lease_until timestamptz(3),
      lease_sequence integer not null default 0 check (lease_sequence >= 0),

      offer_number smallint check (offer_number in (1, 2)),
      offer_until timestamptz(3),

      ended_at timestamptz(3),
      result_id uuid,
      result_digest bytea check (octet_length(result_digest) = 32),
      outcome text check (outcome in ('completed', 'defeated', 'abandoned')),
      score integer check (score between 0 and max_score),
      performance integer check (performance between 0 and 1000),
      continues_applied smallint check (continues_applied between 0 and 2),
      duration_ms integer check (duration_ms >= 0),
      metrics jsonb,
      spend integer check (spend >= 0),
      payout integer check (payout >= 0),
      effects jsonb,

      refund_reason text check (refund_reason in (
        'not_started', 'lease_expired', 'module_crash', 'module_unresponsive', 'server_shutdown',
        'player_cancelled'
      )),
      refund_amount integer check (refund_amount > 0),
      cancel_key uuid,

      unique (account_id, start_key),
      constraint game_session_start check (
        num_nonnulls(started_at, instance_id, module_version, lease_until) = case
          when state = 'charged' then 0
          when refund_reason in ('not_started', 'player_cancelled') then 0
          else 4
        end
      ),
      constraint game_session_lease check (lease_until - charged_at <= interval '900 seconds'),
      constraint game_session_offer check (
        case state
          when 'awaiting_continue' then num_nulls(offer_number, offer_until) = 0
          when 'active' then num_nulls(offer_number, offer_until) in (0, 2)
          else num_nulls(offer_number, offer_until) = 2
        end
      ),
      constraint game_session_end check ((ended_at is not null) = (state in ('settled', 'refunded'))),
      constraint game_session_result check (
        num_nonnulls(
          result_id, result_digest, outcome, score, performance, continues_applied, duration_ms, metrics,
          spend, payout, effects
        ) = case state when 'settled' then 11 else 0 end
      ),
      constraint game_session_refund check (
        num_nonnulls(refund_reason, refund_amount) = case state when 'refunded' then 2 else 0 end
      ),
      constraint game_session_cancellation check (
        (cancel_key is not null) = (refund_reason is not distinct from 'player_cancelled')
      )
    )`.execute(database);
}

async function createIndexes(database: Kysely<unknown>): Promise<void> {
  const open = sql`state in ('charged', 'active', 'awaiting_continue')`;
  for (const statement of [
    sql`create unique index game_session_one_open on platform.game_session (account_id) where ${open}`,
    sql`create index on platform.game_session (charged_at) where ${open}`,
    sql`create index on platform.game_session (tournament_id) where ${open}`,
    sql`create index on platform.game_session (account_id, charged_at desc, id desc)`,
    sql`create index on platform.game_session (charged_at, id) where state = 'settled'`,
    sql`create index on platform.game_session (account_id) where state = 'settled'`,
  ]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one connection runs them one after the other
    await statement.execute(database);
  }
}

/** The end that is stored first is final. */
async function protectEndedSessions(database: Kysely<unknown>): Promise<void> {
  await sql`
    create function platform.refuse_change_of_ended_session() returns trigger
    language plpgsql as $$
    begin
      raise exception 'The session % has already ended', old.id using errcode = 'restrict_violation';
    end
    $$`.execute(database);
  await sql`
    create trigger game_session_is_final before update on platform.game_session
    for each row when (old.state in ('settled', 'refunded'))
    execute function platform.refuse_change_of_ended_session()`.execute(database);
}
