import type { Transaction } from "@knit-arcade/database";

import type { Player } from "../../environment.ts";
import { endAllSessions } from "./sign-in-sessions.ts";

interface Replacement {
  readonly accountId: string;
  readonly emailKey: string;
  readonly passwordHash: string;
  /** The session that may go on. */
  readonly kept?: Player;
}

/**
 * Stores a new password in an account that is locked. Whoever knew the old one loses every way into the account: sessions, links
 * for a reset, also those that are not sent yet, and a pending change of the address.
 */
export async function replacePassword(
  tx: Transaction,
  { accountId, emailKey, passwordHash, kept }: Replacement,
): Promise<void> {
  await tx
    .updateTable("platform.account")
    .set({ password_hash: passwordHash })
    .where("id", "=", accountId)
    .execute();
  await endAllSessions(tx, accountId, kept);
  await tx
    .deleteFrom("platform.email_link")
    .where("account_id", "=", accountId)
    .where("purpose", "=", "reset")
    .execute();
  await tx
    .deleteFrom("platform.email_message")
    .where("kind", "=", "reset")
    .where((query) => query(query.fn<string>("lower", ["recipient"]), "=", emailKey))
    .execute();
  await tx.deleteFrom("platform.email_change").where("account_id", "=", accountId).execute();
}
