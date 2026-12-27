import { type Kysely, sql } from "kysely";

/** Events between modules and their deliveries. See specs/007-game-sessions/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.outbox_event (
      id uuid primary key,
      position bigint not null generated always as identity unique,
      name text not null,
      version integer not null check (version > 0),
      occurred_at timestamptz(3) not null,
      account_id uuid,
      payload jsonb not null check (jsonb_typeof(payload) = 'object'),
      stored_at timestamptz(3) not null
    )`.execute(database);
  // For the removal of old events.
  await sql`create index on platform.outbox_event (stored_at)`.execute(database);

  await sql`
    create table platform.outbox_delivery (
      event_id uuid not null references platform.outbox_event on delete cascade,
      consumer text not null,
      account_id uuid,
      position bigint not null,
      occurred_at timestamptz(3) not null,
      attempts integer not null default 0 check (attempts >= 0),
      next_attempt_at timestamptz(3) not null,
      consumed_at timestamptz(3),
      unique nulls not distinct (event_id, consumer, account_id)
    )`.execute(database);
  await sql`
    create index on platform.outbox_delivery (consumer, account_id, position) where consumed_at is null
  `.execute(database);
  await sql`
    create index on platform.outbox_delivery (occurred_at) where consumed_at is null
  `.execute(database);
}
