import { type DomainEvent, domainEventSchema } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import { describeFailure } from "../../migration-failure.ts";
import type { AfterCommit, EventConsumer } from "./consumer.ts";

const ALARM_AFTER_ATTEMPTS = 10;
const LONGEST_PAUSE_SECONDS = 30;

export interface DeliveryOptions {
  readonly database: Database;
  readonly logger: Logger;
  readonly consumers: ReadonlyMap<string, EventConsumer>;
  readonly now: () => Date;
}

/** One event for one consumer and one account, taken for one attempt. */
interface Delivery {
  readonly event: DomainEvent;
  readonly consumer: string;
  readonly accountId: string | null;
  /** Including the present one. */
  readonly attempts: number;
}

/**
 * Takes the next delivery that is due, and makes one attempt. Returns false if there was none.
 *
 * The attempt and the pause after it are stored before the consumer runs. An event that ends the process is therefore counted
 * too, and another process does not take the delivery at the same time.
 */
export async function deliverNext(
  options: DeliveryOptions,
  { onlyOwnEvents }: { readonly onlyOwnEvents: boolean },
): Promise<boolean> {
  const { database, logger, consumers } = options;
  if (consumers.size === 0) return false;
  const delivery = await database
    .transaction()
    .execute((transaction) => take(transaction, options, onlyOwnEvents));
  if (delivery === undefined) return false;

  const { event, consumer: name, attempts } = delivery;
  const context = { consumer: name, event: event.name, eventId: event.id };
  // Said here and not after the tenth failure, because an attempt that ended the process could not say anything.
  if (attempts === ALARM_AFTER_ATTEMPTS + 1) {
    logger.error({ ...context, attempts: ALARM_AFTER_ATTEMPTS }, "a delivery failed too often");
  }

  let afterCommit: AfterCommit | void;
  try {
    afterCommit = await database
      .transaction()
      .execute((transaction) => consume(transaction, options, delivery));
  } catch (error) {
    logger.warn({ ...context, attempts, failure: describeFailure(error) }, "a delivery failed");
    return true;
  }
  try {
    await afterCommit?.();
  } catch (error) {
    logger.warn({ ...context, failure: describeFailure(error) }, "work after a delivery failed");
  }
  return true;
}

/** Finds the first open delivery of each consumer and account, and counts the attempt. */
async function take(
  transaction: Transaction,
  { consumers, now }: DeliveryOptions,
  onlyOwnEvents: boolean,
): Promise<Delivery | undefined> {
  const instant = now();
  const row = await transaction
    .selectFrom("platform.outbox_delivery as delivery")
    .innerJoin("platform.outbox_event as event", "event.id", "delivery.event_id")
    .select([
      "event.id",
      "event.name",
      "event.version",
      "event.occurred_at",
      "event.account_id as own_account_id",
      "event.payload",
      "delivery.consumer",
      "delivery.account_id",
      "delivery.attempts",
    ])
    .where("delivery.consumed_at", "is", null)
    .where("delivery.next_attempt_at", "<=", instant)
    // An earlier or a later release can have others.
    .where("delivery.consumer", "in", [...consumers.keys()])
    // Never true without an account, so these deliveries have no order.
    .where((delivery) =>
      delivery.not(
        delivery.exists(
          delivery
            .selectFrom("platform.outbox_delivery as earlier")
            .select("earlier.event_id")
            .whereRef("earlier.consumer", "=", "delivery.consumer")
            .whereRef("earlier.account_id", "=", "delivery.account_id")
            .where("earlier.consumed_at", "is", null)
            .whereRef("earlier.position", "<", "delivery.position"),
        ),
      ),
    )
    .$if(onlyOwnEvents, (query) => query.where("event.account_id", "is not", null))
    .orderBy("delivery.position")
    .limit(1)
    .forUpdate("delivery")
    .skipLocked()
    .executeTakeFirst();
  if (row === undefined) return undefined;

  const attempts = row.attempts + 1;
  const pause = Math.min(2 ** row.attempts, LONGEST_PAUSE_SECONDS);
  const { consumer, account_id: accountId } = row;
  await update(transaction, { eventId: row.id, consumer, accountId })
    .set({ attempts, next_attempt_at: new Date(instant.getTime() + pause * 1000) })
    .execute();
  const event = domainEventSchema.parse({
    id: row.id,
    name: row.name,
    version: row.version,
    occurredAt: row.occurred_at,
    accountId: row.own_account_id,
    payload: row.payload,
  });
  return { event, consumer, accountId, attempts };
}

/** Commits the effect of the consumer together with the note that it consumed the event. */
async function consume(
  transaction: Transaction,
  { consumers, now }: DeliveryOptions,
  { event, consumer, accountId, attempts }: Delivery,
): Promise<AfterCommit | void> {
  // Another process may have taken the delivery meanwhile, if this one was slower than the pause.
  const mine = await transaction
    .selectFrom("platform.outbox_delivery")
    .select("attempts")
    .where("event_id", "=", event.id)
    .where("consumer", "=", consumer)
    .where("account_id", accountId === null ? "is" : "=", accountId)
    .where("consumed_at", "is", null)
    .where("attempts", "=", attempts)
    // Waits, because another place that looks for its next delivery may lock this row for a moment.
    .forUpdate()
    .executeTakeFirst();
  if (mine === undefined) return undefined;
  const afterCommit = await consumers.get(consumer)?.handle(transaction, event, accountId);
  await update(transaction, { eventId: event.id, consumer, accountId })
    .set({ consumed_at: now() })
    .execute();
  return afterCommit;
}

interface Key {
  readonly eventId: string;
  readonly consumer: string;
  readonly accountId: string | null;
}

function update(transaction: Transaction, { eventId, consumer, accountId }: Key) {
  return transaction
    .updateTable("platform.outbox_delivery")
    .where("event_id", "=", eventId)
    .where("consumer", "=", consumer)
    .where("account_id", accountId === null ? "is" : "=", accountId);
}
