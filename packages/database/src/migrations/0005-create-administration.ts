import { type Kysely, sql } from "kysely";

/** Definitions in force, switches, commands and the audit. See specs/023-content-management/data-model.md. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    create table platform.definition (
      kind text not null,
      id uuid not null,
      version integer not null check (version > 0),
      document jsonb,
      content_hash bytea not null,
      accepted_at timestamptz(3) not null,
      administrator_id uuid,
      administrator_name text,
      primary key (kind, id),
      check ((administrator_id is null) = (administrator_name is null))
    )`.execute(database);

  await sql`
    create table platform.part_switch (
      part text primary key
        check (part in ('registration', 'paid_sessions', 'tournament_entries', 'shop', 'exchange')),
      open boolean not null,
      changed_at timestamptz(3) not null,
      administrator_id uuid not null,
      reason text not null
    )`.execute(database);

  await sql`
    create table platform.admin_command (
      key uuid primary key,
      administrator_id uuid not null,
      request_hash bytea not null,
      status integer not null,
      response jsonb not null,
      created_at timestamptz(3) not null
    )`.execute(database);
  // For the removal of old keys.
  await sql`create index on platform.admin_command (created_at)`.execute(database);

  await createAudit(database);
}

async function createAudit(database: Kysely<unknown>): Promise<void> {
  // Without a reference to the account, because an entry outlives it.
  await sql`
    create table platform.admin_audit_entry (
      id uuid primary key,
      at timestamptz(3) not null,
      administrator_id uuid not null,
      administrator_name text not null,
      action text not null,
      target_type text not null,
      target_id text,
      reason text,
      reason_erased_at timestamptz(3),
      result text not null,
      details jsonb not null check (jsonb_typeof(details) = 'object'),
      check (reason is null or reason_erased_at is null)
    )`.execute(database);
  await sql`create index on platform.admin_audit_entry (at, id)`.execute(database);
  await sql`create index on platform.admin_audit_entry (administrator_id, at)`.execute(database);
  await sql`create index on platform.admin_audit_entry (target_id, at)`.execute(database);

  await sql`
    create function platform.protect_admin_audit_entry() returns trigger language plpgsql as $$
    declare
      erased platform.admin_audit_entry;
    begin
      if tg_op = 'DELETE' then
        if old.at > now() - interval '730 days' then
          raise exception 'An entry of the audit is kept for 730 days';
        end if;
        return old;
      end if;
      -- The deletion of an account erases the reason and what names the person, and nothing else.
      erased := old;
      erased.reason := null;
      erased.reason_erased_at := new.reason_erased_at;
      erased.details := old.details - 'nickname' - 'email';
      if new.reason_erased_at is null or old.reason_erased_at is not null or new is distinct from erased then
        raise exception 'An entry of the audit cannot be changed';
      end if;
      return new;
    end $$`.execute(database);
  await sql`
    create trigger protect before update or delete on platform.admin_audit_entry
    for each row execute function platform.protect_admin_audit_entry()`.execute(database);

  await sql`
    create function platform.refuse_truncate() returns trigger language plpgsql as $$
    begin
      raise exception 'The audit cannot be emptied';
    end $$`.execute(database);
  await sql`
    create trigger protect_all before truncate on platform.admin_audit_entry
    for each statement execute function platform.refuse_truncate()`.execute(database);
}
