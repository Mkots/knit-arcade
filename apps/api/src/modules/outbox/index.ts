import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { EventConsumer } from "./consumer.ts";
import { createLoop, type DeliveryLoop } from "./loop.ts";
import { createPublish, type EventPayloads, type Publish } from "./publish.ts";

export type { AfterCommit, EventConsumer } from "./consumer.ts";
export { hasPendingEvents, storedAt } from "./pending.ts";
export type { Publish } from "./publish.ts";

interface OutboxOptions {
  readonly database: Database;
  readonly logger: Logger;
  readonly now: () => Date;
  readonly payloads: EventPayloads;
}

export interface Outbox extends DeliveryLoop {
  readonly publish: Publish;
  /** Adds a consumer before the start. It gets the events from then on. */
  readonly subscribe: (consumer: EventConsumer) => void;
}

/**
 * Lets modules tell others what happened. A module that publishes and commits calls `wake` afterwards, if a second is too long
 * to wait.
 */
export function createOutbox({ database, logger, now, payloads }: OutboxOptions): Outbox {
  const consumers = new Map<string, EventConsumer>();
  const loop = createLoop({ database, logger, consumers, now });
  return {
    ...loop,
    publish: createPublish({ payloads, consumers, now }),
    subscribe: (consumer) => {
      if (consumers.has(consumer.name)) throw new Error(`${consumer.name} is subscribed already`);
      const unknown = consumer.events.filter((name) => !Object.hasOwn(payloads, name));
      if (unknown.length > 0) throw new Error(`There is no event ${unknown.join(", ")}`);
      consumers.set(consumer.name, consumer);
    },
  };
}
