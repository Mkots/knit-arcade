import type { Transaction } from "@knit-arcade/database";

const OPEN_STATES = ["charged", "active", "awaiting_continue"] as const;

/** Whether a player has a paid session that is neither settled nor refunded. */
export async function hasOpenSessions(
  tx: Transaction,
  { accountId }: { readonly accountId: string },
): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.game_session")
    .select("id")
    .where("account_id", "=", accountId)
    .where("state", "in", OPEN_STATES)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}
