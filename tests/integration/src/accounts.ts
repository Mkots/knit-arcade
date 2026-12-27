import type { Transaction } from "@knit-arcade/database";

/** Removes everything personal from the row of an account, as its deletion does. */
export async function eraseAccount(tx: Transaction, accountId: string, now: Date): Promise<void> {
  await tx
    .updateTable("platform.account")
    .set({
      email: null,
      email_key: null,
      nickname: null,
      nickname_key: null,
      password_hash: null,
      registered_at: null,
      closed_at: now,
    })
    .where("id", "=", accountId)
    .execute();
}
