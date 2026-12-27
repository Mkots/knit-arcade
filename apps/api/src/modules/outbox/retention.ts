import type { Database } from "@knit-arcade/database";

const KEEP_MS = 90 * 24 * 60 * 60 * 1000;

/** Removes events 90 days after their last delivery was consumed, or after they were stored if they never had one. */
export async function removeOldEvents(database: Database, now: Date): Promise<void> {
  const limit = new Date(now.getTime() - KEEP_MS);
  await database
    .deleteFrom("platform.outbox_event as event")
    .where("event.stored_at", "<=", limit)
    .where((event) =>
      event.not(
        event.exists(
          event
            .selectFrom("platform.outbox_delivery as delivery")
            .select("delivery.event_id")
            .whereRef("delivery.event_id", "=", "event.id")
            .where((delivery) =>
              delivery.or([
                delivery("delivery.consumed_at", "is", null),
                delivery("delivery.consumed_at", ">", limit),
              ]),
            ),
        ),
      ),
    )
    .execute();
}
