import { domainEventPayloads } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

/** The events of these tests: the real ones, and one about several players. */
export const payloads = {
  ...domainEventPayloads,
  "test.closed": { 1: z.object({ accountIds: z.array(z.uuid()) }) },
};

/** What the consumers of these tests do. It has no unique key, so an effect that happens twice is visible. */
export async function createEffects(database: Database): Promise<void> {
  await sql`
    create table public.effect (
      position bigint generated always as identity, consumer text, event_id uuid, account_id uuid
    )`.execute(database);
}

interface Effect {
  readonly consumer: string;
  readonly eventId: string;
  readonly accountId: string | null;
}

export async function recordEffect(
  transaction: Transaction,
  { consumer, eventId, accountId }: Effect,
): Promise<void> {
  await sql`
    insert into public.effect (consumer, event_id, account_id)
    values (${consumer}, ${eventId}, ${accountId})`.execute(transaction);
}

/** All effects of a consumer, in the order in which they happened. */
export async function readEffects(database: Database, consumer: string): Promise<Effect[]> {
  const { rows } = await sql<Effect>`
    select consumer, event_id as "eventId", account_id as "accountId"
    from public.effect where consumer = ${consumer} order by position`.execute(database);
  return rows;
}
