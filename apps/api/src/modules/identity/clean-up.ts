import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import { findExpiry } from "./sign-in-sessions.ts";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

interface CleaningOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/** Removes at the start, and then every hour, what nobody needs any more. */
export function startCleaning({ database, clock, logger }: CleaningOptions): {
  readonly stop: () => Promise<void>;
} {
  let running: Promise<void> = Promise.resolve();
  const start = (): void => {
    running = cleanUp(database, clock()).then(
      (counts) => logger.info(counts, "accounts cleaned up"),
      (error: unknown) => logger.warn({ err: error }, "accounts not cleaned up"),
    );
  };
  start();
  const timer = setInterval(start, HOUR_MS);
  return {
    stop: async () => {
      clearInterval(timer);
      await running;
    },
  };
}

async function cleanUp(
  database: Database,
  now: Date,
): Promise<{ removed: number; waitingEmails: number; oldestEmailMs: number }> {
  const before = (milliseconds: number): Date => new Date(now.getTime() - milliseconds);
  const { lastUse, start } = findExpiry(now);
  const results = await Promise.all([
    database
      .deleteFrom("platform.sign_in_session")
      .where((query) =>
        query.or([query("last_used_at", "<=", lastUse), query("started_at", "<=", start)]),
      )
      .executeTakeFirst(),
    database
      .deleteFrom("platform.registration_key")
      .where("created_at", "<=", before(DAY_MS))
      .executeTakeFirst(),
    database
      .deleteFrom("platform.email_change")
      .where("requested_at", "<=", before(2 * DAY_MS))
      .executeTakeFirst(),
    database
      .deleteFrom("platform.email_link")
      .where("created_at", "<=", before(30 * DAY_MS))
      .executeTakeFirst(),
    database
      .deleteFrom("platform.email_message")
      .where("state", "=", "given_up")
      .where("give_up_at", "<=", before(30 * DAY_MS))
      .executeTakeFirst(),
  ]);
  const { waiting, oldest } = await database
    .selectFrom("platform.email_message")
    .select((query) => [query.fn.countAll().as("waiting"), query.fn.min("created_at").as("oldest")])
    .where("state", "=", "waiting")
    .executeTakeFirstOrThrow();
  return {
    removed: results.reduce((sum, { numDeletedRows }) => sum + Number(numDeletedRows), 0),
    waitingEmails: Number(waiting),
    oldestEmailMs: oldest === null ? 0 : now.getTime() - oldest.getTime(),
  };
}
