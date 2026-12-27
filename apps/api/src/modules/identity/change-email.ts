import { randomUUIDv7 } from "node:crypto";

import type { Account } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { Player } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { emailTaken } from "./accounts.ts";
import {
  checkCurrentPasswordField,
  lockPlayer,
  lockProven,
  proveCurrentPassword,
} from "./current-password.ts";
import type { Dependencies } from "./dependencies.ts";
import { requireEmail } from "./email-address.ts";
import { queueEmail } from "./email-queue.ts";
import { refuseFields } from "./fields.ts";
import { requireAccount } from "./open-session.ts";

/** Asks for a new address. It takes effect when the link that is sent to it was confirmed, and the old address is told now. */
// [impl:player-identity/fr-014#1]
export async function requestEmailChange(
  dependencies: Dependencies,
  player: Player,
  request: { readonly email: string; readonly currentPassword: string },
): Promise<Account> {
  const { database, limits, emails } = dependencies;
  const { email, emailKey } = requireEmail(
    request.email,
    checkCurrentPasswordField(request.currentPassword),
  );
  const attempt = await limits.attempt(["emailAccount", player.accountId]);
  try {
    const hash = await proveCurrentPassword(dependencies, player, request.currentPassword);
    const account = await database.transaction().execute(async (tx) => {
      const present = await lockProven(tx, player, hash);
      if (present.emailKey === emailKey) {
        throw refuseFields([{ field: "email", rule: "invalid" }]);
      }
      if (await isTaken(tx, emailKey)) throw emailTaken();
      await recordChange(dependencies, tx, {
        accountId: player.accountId,
        email,
        emailKey,
        oldEmail: present.email,
      });
      return requireAccount(tx, player.accountId);
    });
    emails.wake();
    return account;
  } catch (error) {
    // A taken address counts, so that a player cannot test addresses without a limit.
    if (!(error instanceof Refusal && error.code === "email_taken")) await attempt.giveBack();
    throw error;
  }
}

async function isTaken(tx: Transaction, emailKey: string): Promise<boolean> {
  const owner = await tx
    .selectFrom("platform.account")
    .select("id")
    .where("email_key", "=", emailKey)
    .executeTakeFirst();
  return owner !== undefined;
}

interface Change {
  readonly accountId: string;
  readonly email: string;
  readonly emailKey: string;
  readonly oldEmail: string;
}

/** The new identifier makes the links of an earlier request useless. */
async function recordChange(
  { clock }: Dependencies,
  tx: Transaction,
  { accountId, email, emailKey, oldEmail }: Change,
): Promise<void> {
  const now = clock();
  const changeId = randomUUIDv7();
  const change = { id: changeId, email, email_key: emailKey, requested_at: now };
  await tx
    .insertInto("platform.email_change")
    .values({ account_id: accountId, ...change })
    .onConflict((conflict) => conflict.column("account_id").doUpdateSet(change))
    .execute();
  await queueEmail(tx, { kind: "change", accountId, recipient: email, changeId, now });
  await queueEmail(tx, { kind: "change_notice", accountId, recipient: oldEmail, now });
}

/** Sends another link for the present address. There is nothing to do if it is confirmed. */
export async function requestConfirmation(
  { database, clock, limits, emails }: Dependencies,
  player: Player,
): Promise<void> {
  const { accountId } = player;
  const attempt = await limits.attempt(["emailAccount", accountId]);
  let isQueued = false;
  try {
    isQueued = await database.transaction().execute(async (tx) => {
      const { email, isEmailConfirmed } = await lockPlayer(tx, player);
      if (isEmailConfirmed) return false;
      await queueEmail(tx, { kind: "confirm", accountId, recipient: email, now: clock() });
      return true;
    });
  } finally {
    if (!isQueued) await attempt.giveBack();
  }
  if (isQueued) emails.wake();
}
