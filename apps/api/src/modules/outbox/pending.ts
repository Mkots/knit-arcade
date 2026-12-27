import type { Transaction } from "@knit-arcade/database";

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
