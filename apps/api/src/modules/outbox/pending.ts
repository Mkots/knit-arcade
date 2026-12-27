import type { Database, Transaction } from "@knit-arcade/database";

/** Says whether any delivery of an event with an earlier cause is still open. */
export async function hasPendingEvents(
  transaction: Transaction,
  { occurredBefore }: { readonly occurredBefore: Date },
): Promise<boolean> {
  const open = await transaction
    .selectFrom("platform.outbox_delivery")
    .select("event_id")
    .where("consumed_at", "is", null)
    .where("occurred_at", "<", occurredBefore)
    .limit(1)
    .executeTakeFirst();
  return open !== undefined;
}

/** When the module that caused an event committed it, by the clock of the platform. */
export async function storedAt(transaction: Transaction, eventId: string): Promise<Date> {
  const event = await transaction
    .selectFrom("platform.outbox_event")
    .select("stored_at")
    .where("id", "=", eventId)
    .executeTakeFirstOrThrow();
  return event.stored_at;
}

/** For the log: how many deliveries are open, and how long the oldest one waits. Null if there is none. */
export async function readBacklog(
  database: Database,
  now: Date,
): Promise<{ readonly open: number; readonly oldestSeconds: number | null }> {
  const { open, oldest } = await database
    .selectFrom("platform.outbox_delivery as delivery")
    .innerJoin("platform.outbox_event as event", "event.id", "delivery.event_id")
    .select(({ fn }) => [
      fn.countAll<string>().as("open"),
      fn.min<Date | null>("event.stored_at").as("oldest"),
    ])
    .where("delivery.consumed_at", "is", null)
    .executeTakeFirstOrThrow();
  const oldestSeconds =
    oldest === null ? null : Math.max(0, Math.round((now.getTime() - oldest.getTime()) / 1000));
  return { open: Number(open), oldestSeconds };
}
