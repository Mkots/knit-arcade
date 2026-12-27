import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";
import type { Logger } from "pino";

import { repeatHourly } from "../../repeat-hourly.ts";

const KEYS_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

interface RetentionOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/** Removes keys of commands after 30 days and entries of the audit after 730 days. */
export async function removeOldRecords({
  database,
  clock,
}: Pick<RetentionOptions, "database" | "clock">): Promise<{ keys: number; entries: number }> {
  const keys = await database
    .deleteFrom("platform.admin_command")
    .where("created_at", "<=", new Date(clock().getTime() - KEYS_KEPT_MS))
    .executeTakeFirst();
  // By the clock of the database, whose trigger refuses to delete a younger entry.
  const entries = await database
    .deleteFrom("platform.admin_audit_entry")
    .where("at", "<=", sql<Date>`now() - interval '730 days'`)
    .executeTakeFirst();
  return { keys: Number(keys.numDeletedRows), entries: Number(entries.numDeletedRows) };
}

export function startRetention(options: RetentionOptions): { readonly stop: () => Promise<void> } {
  return repeatHourly(() => removeOldRecords(options), {
    logger: options.logger,
    done: "administration cleaned up",
    failed: "administration not cleaned up",
  });
}
