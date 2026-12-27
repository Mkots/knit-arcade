import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

const KEY = "seasons:closing";

/** Only one closing at a time, and none while an account is being deleted. The lock stays until the end of the transaction. */
export async function takeClosingLock(tx: Transaction): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended(${KEY}, 0))`.execute(tx);
}

/** Deletions do not wait for each other, only for a closing. */
export async function shareClosingLock(tx: Transaction): Promise<void> {
  await sql`select pg_advisory_xact_lock_shared(hashtextextended(${KEY}, 0))`.execute(tx);
}

/** Whoever closes a season gives up instead of holding up players for long. The next pass tries again. */
export async function limitWaiting(tx: Transaction): Promise<void> {
  await sql`set local lock_timeout = '5s'`.execute(tx);
}
