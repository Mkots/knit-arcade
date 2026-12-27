import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

/**
 * Puts all starts into one order until the transaction ends. A start reads its instant after this lock, so whoever holds it sees
 * every session that was charged before. See "Start lock and closings" in specs/007-game-sessions/plan.md.
 */
export async function takeStartLock(tx: Transaction): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended('game-sessions:start', 0))`.execute(tx);
}
