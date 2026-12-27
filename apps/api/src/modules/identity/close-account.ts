import type { Transaction } from "@knit-arcade/database";

import type { Player } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { checkCurrentPasswordField, lockProven, proveCurrentPassword } from "./current-password.ts";
import type { Dependencies } from "./dependencies.ts";
import { checkFields } from "./fields.ts";

/** Deletes an account in every module together, or not at all if one of them refuses. Nothing brings it back. */
// [impl:player-identity/fr-017#1]
export async function closeAccount(
  dependencies: Dependencies,
  player: Player,
  currentPassword: string,
): Promise<void> {
  const { database, clock, participants, publish, logger } = dependencies;
  const { accountId } = player;
  checkFields(checkCurrentPasswordField(currentPassword));
  const provenHash = await proveCurrentPassword(dependencies, player, currentPassword);
  await database.transaction().execute(async (tx) => {
    const { emailKey } = await lockProven(tx, player, provenHash);
    const now = clock();
    /* oxlint-disable eslint/no-await-in-loop -- their order is the order of the locks */
    for (const participant of participants) {
      const code = await participant.mayClose?.(tx, accountId);
      if (code !== undefined) throw new Refusal(409, code, "The account cannot be deleted now");
    }
    for (const participant of participants) await participant.closeAccount(tx, accountId);
    /* oxlint-enable eslint/no-await-in-loop */
    await erase(tx, { accountId, emailKey, now });
    await publish(tx, {
      name: "account.closed",
      version: 1,
      occurredAt: now,
      accountId,
      payload: {},
    });
  });
  logger.info("account closed");
}

interface Erasure {
  readonly accountId: string;
  readonly emailKey: string;
  readonly now: Date;
}

/** Removes everything personal. Only the identifier stays, because records of value refer to it. */
// [impl:player-identity/fr-018#1]
async function erase(tx: Transaction, { accountId, emailKey, now }: Erasure): Promise<void> {
  await tx.deleteFrom("platform.sign_in_session").where("account_id", "=", accountId).execute();
  await tx.deleteFrom("platform.email_change").where("account_id", "=", accountId).execute();
  await tx.deleteFrom("platform.email_link").where("account_id", "=", accountId).execute();
  await tx.deleteFrom("platform.account_block").where("account_id", "=", accountId).execute();
  await tx
    .deleteFrom("platform.email_message")
    .where((query) =>
      query.or([
        query("account_id", "=", accountId),
        // A requested reset only has the address.
        query(query.fn<string | null>("lower", ["recipient"]), "=", emailKey),
      ]),
    )
    .execute();
  // The key stays for its time, so that a late repetition does not create the account again.
  await tx
    .updateTable("platform.registration_key")
    .set({ account_id: null })
    .where("account_id", "=", accountId)
    .execute();
  await tx
    .updateTable("platform.account")
    .set({
      email: null,
      email_key: null,
      email_confirmed_at: null,
      nickname: null,
      nickname_key: null,
      password_hash: null,
      registered_at: null,
      closed_at: now,
    })
    .where("id", "=", accountId)
    .execute();
}
