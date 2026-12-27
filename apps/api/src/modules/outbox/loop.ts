import { describeFailure } from "../../migration-failure.ts";
import { deliverNext, type DeliveryOptions } from "./deliver.ts";
import { readBacklog } from "./pending.ts";
import { removeOldEvents } from "./retention.ts";

const LOOK_EVERY_MS = 1000;
const COUNT_EVERY_MS = 60_000;
const REMOVE_EVERY_MS = 60 * 60 * 1000;

/** How many deliveries run at the same time. Those of events about many accounts can only have the first places. */
const PLACES = [
  { onlyOwnEvents: false },
  { onlyOwnEvents: false },
  { onlyOwnEvents: true },
  { onlyOwnEvents: true },
];

export interface DeliveryLoop {
  /** Lets the loop look at once, instead of within a second. */
  readonly wake: () => void;
  readonly start: () => void;
  /** Resolves when the deliveries in progress have ended. */
  readonly stop: () => Promise<void>;
}

export function createLoop(options: DeliveryOptions): DeliveryLoop {
  const { database, logger, now } = options;
  let running: AbortController | undefined;
  let isDatabaseLost = false;
  let deliveries: Promise<unknown> = Promise.resolve();
  let removal: Promise<unknown> = Promise.resolve();
  let count: Promise<unknown> = Promise.resolve();
  let timers: NodeJS.Timeout[] = [];
  let nextWake = Promise.withResolvers<void>();

  const wake = (): void => {
    nextWake.resolve();
    nextWake = Promise.withResolvers();
  };

  /** A lost database is reported once, and asked again with the usual pause. */
  const attempt = async (place: (typeof PLACES)[number]): Promise<boolean> => {
    try {
      const hasDelivered = await deliverNext(options, place);
      isDatabaseLost = false;
      return hasDelivered;
    } catch (error) {
      if (!isDatabaseLost) {
        logger.warn({ failure: describeFailure(error) }, "the outbox cannot reach its events");
      }
      isDatabaseLost = true;
      return false;
    }
  };

  const fill = async (
    place: (typeof PLACES)[number],
    { signal: stopped }: AbortController,
  ): Promise<void> => {
    while (!stopped.aborted) {
      // Taken before the attempt, so that a wake during it is not lost.
      const { promise: woken } = nextWake;
      /* oxlint-disable eslint/no-await-in-loop -- a place has one delivery at a time */
      // The next delivery of the same account may belong to another place.
      if (await attempt(place)) wake();
      else await waitFor(woken, LOOK_EVERY_MS);
      /* oxlint-enable eslint/no-await-in-loop */
    }
  };

  const remove = (): void => {
    removal = removeOldEvents(database, now()).catch((error: unknown) => {
      logger.warn({ failure: describeFailure(error) }, "old events were not removed");
    });
  };

  const writeNumbers = (): void => {
    count = readBacklog(database, now()).then(
      (backlog) => logger.info(backlog, "open deliveries"),
      // A lost database is reported by the deliveries.
      () => {},
    );
  };

  return {
    wake,
    start: () => {
      if (running !== undefined) return;
      const run = new AbortController();
      running = run;
      deliveries = Promise.all(PLACES.map((place) => fill(place, run)));
      timers = [setInterval(remove, REMOVE_EVERY_MS), setInterval(writeNumbers, COUNT_EVERY_MS)];
      remove();
      writeNumbers();
    },
    stop: async () => {
      running?.abort();
      running = undefined;
      for (const timer of timers) clearInterval(timer);
      wake();
      await Promise.all([deliveries, removal, count]);
    },
  };
}

async function waitFor(woken: Promise<void>, milliseconds: number): Promise<void> {
  const { promise: passed, resolve } = Promise.withResolvers<void>();
  const pause = setTimeout(resolve, milliseconds);
  await Promise.race([woken, passed]);
  clearTimeout(pause);
}
