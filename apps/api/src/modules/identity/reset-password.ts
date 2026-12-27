import { lockRow } from "./accounts.ts";
import type { Dependencies } from "./dependencies.ts";
import { requireEmail } from "./email-address.ts";
import { queueEmail } from "./email-queue.ts";
import { refuseFields } from "./fields.ts";
import { describeNetwork } from "./limits.ts";
import { findLink, linkInvalid } from "./links.ts";
import { findBrokenRule } from "./password-rules.ts";
import { replacePassword } from "./replace-password.ts";

/**
 * Records the same row for every address. Whether there is an account is only looked up when the email is sent, so neither the
 * answer nor its time tells it.
 */
export async function requestReset(
  { database, clock, limits, emails }: Dependencies,
  request: { readonly email: string; readonly clientAddress: string },
): Promise<void> {
  const { email, emailKey } = requireEmail(request.email);
  const network = describeNetwork(request.clientAddress);
  const attempt = await limits.attempt(["resetAddress", emailKey], ["resetNetwork", network]);
  try {
    await database
      .transaction()
      .execute((tx) => queueEmail(tx, { kind: "reset", recipient: email, now: clock() }));
  } catch (error) {
    await attempt.giveBack();
    throw error;
  }
  emails.wake();
}

/** Sets a new password with a link. Of several requests with one link, the first one wins. */
// [impl:player-identity/fr-010#1]
export async function resetPassword(
  { database, clock, passwords }: Dependencies,
  { token, newPassword }: { readonly token: string; readonly newPassword: string },
): Promise<void> {
  const findWorking = async (reader: Dependencies["database"]) => {
    const link = await findLink(reader, token);
    const isWorking = link?.purpose === "reset" && !link.isUsed && link.expiresAt > clock();
    if (!isWorking) throw linkInvalid();
    return link;
  };

  const { accountId, emailKey } = await findWorking(database);
  const rule = findBrokenRule(newPassword, emailKey);
  // The link goes on working, so that the visitor can choose another password.
  if (rule !== undefined) throw refuseFields([{ field: "newPassword", rule }]);
  const passwordHash = await passwords.hash(newPassword);
  await database.transaction().execute(async (tx) => {
    const account = await lockRow(tx, accountId);
    // The request before may have used the link or changed the address while this one waited.
    await findWorking(tx);
    if (account?.emailKey !== emailKey) throw linkInvalid();
    await replacePassword(tx, { accountId, emailKey, passwordHash });
  });
}
