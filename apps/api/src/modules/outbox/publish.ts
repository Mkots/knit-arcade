import { randomUUIDv7 } from "node:crypto";

import { type DomainEvent, domainEventSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import type { z } from "zod";

import type { EventConsumer } from "./consumer.ts";

/** The schema of each payload, by the name and the version of its event. */
export type EventPayloads = Readonly<
  Record<string, Readonly<Record<number, z.ZodType<Record<string, unknown>>>>>
>;

export type Publish = (transaction: Transaction, event: Omit<DomainEvent, "id">) => Promise<void>;

interface PublishOptions {
  readonly payloads: EventPayloads;
  readonly consumers: ReadonlyMap<string, EventConsumer>;
  readonly now: () => Date;
}

/** Stores an event and its open deliveries in the transaction of its cause. */
export function createPublish({ payloads, consumers, now }: PublishOptions): Publish {
  return async (transaction, input) => {
    const schema = payloads[input.name]?.[input.version];
    if (schema === undefined) {
      throw new Error(`The event ${input.name} has no version ${input.version}`);
    }
    const event = domainEventSchema.parse({
      ...input,
      id: randomUUIDv7(),
      payload: schema.parse(input.payload),
    });
    const storedAt = now();
    const { position } = await transaction
      .insertInto("platform.outbox_event")
      .values({
        id: event.id,
        name: event.name,
        version: event.version,
        occurred_at: event.occurredAt,
        account_id: event.accountId,
        payload: JSON.stringify(event.payload),
        stored_at: storedAt,
      })
      .returning("position")
      .executeTakeFirstOrThrow();

    const deliveries = [...consumers.values()].flatMap((consumer) =>
      findAccounts(consumer, event).map((accountId) => ({ consumer: consumer.name, accountId })),
    );
    if (deliveries.length === 0) return;
    // Arrays instead of one parameter for each value, because an event can be about thousands of accounts.
    await sql`
      insert into platform.outbox_delivery
        (event_id, consumer, account_id, position, occurred_at, next_attempt_at)
      select ${event.id}, consumer, account_id, ${position}, ${event.occurredAt}, ${storedAt}
      from unnest(
        ${deliveries.map(({ consumer }) => consumer)}::text[],
        ${deliveries.map(({ accountId }) => accountId)}::uuid[]
      ) as delivery (consumer, account_id)`.execute(transaction);
  };
}

function findAccounts(consumer: EventConsumer, event: DomainEvent): readonly (string | null)[] {
  if (!consumer.events.includes(event.name)) return [];
  if (event.accountId !== null || consumer.accountsOf === undefined) return [event.accountId];
  return [...new Set(consumer.accountsOf(event))];
}
