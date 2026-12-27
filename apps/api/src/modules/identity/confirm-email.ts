import type { Transaction } from "@knit-arcade/database";

import { Refusal } from "../../refusal.ts";
import { describeAddressError, type LockedAccount, lockRow, refuseBlocked } from "./accounts.ts";
import type { Dependencies } from "./dependencies.ts";
import { findLink, linkInvalid } from "./links.ts";
import { hashToken } from "./sign-in-sessions.ts";

type Confirmation = "confirmed" | "already_confirmed";
type Link = NonNullable<Awaited<ReturnType<typeof findLink>>>;

/** Confirms the address to which a link was sent, on whatever device. The link of a change brings the new address into force. */
// [impl:player-identity/fr-012#1]
export async function confirmEmail(
  dependencies: Dependencies,
  token: string,
): Promise<Confirmation> {
  const { database } = dependencies;
  const link = await findLink(database, token);
  if (link === undefined || link.purpose === "reset") throw linkInvalid();
  try {
    return await database
      .transaction()
      .execute((tx) => confirm(dependencies, tx, link.accountId, token));
  } catch (error) {
    const refusal = describeAddressError(error);
    if (refusal instanceof Refusal && refusal.code === "email_taken") {
      // Another account was faster, so this change can never happen.
      await database.deleteFrom("platform.email_change").where("id", "=", link.changeId).execute();
    }
    throw refusal;
  }
}

async function confirm(
  { clock, grantEmailBonus }: Dependencies,
  tx: Transaction,
  accountId: string,
  token: string,
): Promise<Confirmation> {
  const account = await lockRow(tx, accountId);
  // Another request may have used the link, or replaced the address, while this one waited for the lock.
  const link = await findLink(tx, token);
  if (account === undefined || link === undefined) throw linkInvalid();
  if (link.emailKey === account.emailKey && account.isEmailConfirmed) return "already_confirmed";
  const now = clock();
  if (link.isUsed || link.expiresAt <= now) throw linkInvalid();

  const email = await findConfirmedAddress(tx, link, account);
  await refuseBlocked(tx, accountId, now);
  await tx
    .updateTable("platform.account")
    .set({ email, email_key: link.emailKey, email_confirmed_at: now })
    .where("id", "=", accountId)
    .execute();
  if (link.emailKey !== account.emailKey) await forgetAddress(tx, accountId, account.emailKey);
  await tx
    .updateTable("platform.email_link")
    .set({ used_at: now })
    .where("token_hash", "=", hashToken(token))
    .execute();
  // [impl:player-identity/fr-013#1]
  await grantEmailBonus(tx, accountId);
  return "confirmed";
}

/** The address as it was typed, if the link still belongs to it. */
async function findConfirmedAddress(
  tx: Transaction,
  { purpose, emailKey, accountId, changeId }: Link,
  account: LockedAccount,
): Promise<string> {
  if (purpose === "confirm") {
    if (emailKey !== account.emailKey) throw linkInvalid();
    return account.email;
  }
  const change = await tx
    .selectFrom("platform.email_change")
    .select("email")
    .where("account_id", "=", accountId)
    .where("id", "=", changeId)
    .executeTakeFirst();
  if (change === undefined) throw linkInvalid();
  return change.email;
}

/** Ends the change, and makes every link useless that was sent to the old address. */
async function forgetAddress(tx: Transaction, accountId: string, emailKey: string): Promise<void> {
  await tx.deleteFrom("platform.email_change").where("account_id", "=", accountId).execute();
  await tx
    .deleteFrom("platform.email_link")
    .where("account_id", "=", accountId)
    .where("email_key", "=", emailKey)
    .execute();
}
