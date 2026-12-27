import type { FieldError } from "@knit-arcade/contracts";

import type { Player } from "../../environment.ts";
import { readAccount, signInRequired } from "./accounts.ts";
import { checkCurrentPasswordField, lockProven, proveCurrentPassword } from "./current-password.ts";
import type { Dependencies } from "./dependencies.ts";
import { checkFields } from "./fields.ts";
import { findBrokenRule } from "./password-rules.ts";
import { replacePassword } from "./replace-password.ts";

/** Replaces the password of a player, who stays signed in only here. */
// [impl:player-identity/fr-011#1]
export async function changePassword(
  dependencies: Dependencies,
  player: Player,
  request: { readonly currentPassword: string; readonly newPassword: string },
): Promise<void> {
  const { database, passwords } = dependencies;
  const present = await readAccount(database, player.accountId);
  if (present === undefined) throw signInRequired();
  const rule = findBrokenRule(request.newPassword, present.email.toLowerCase());
  checkFields([
    ...checkCurrentPasswordField(request.currentPassword),
    ...(rule === undefined ? [] : [{ field: "newPassword", rule } satisfies FieldError]),
  ]);
  const provenHash = await proveCurrentPassword(dependencies, player, request.currentPassword);
  const passwordHash = await passwords.hash(request.newPassword);
  await database.transaction().execute(async (tx) => {
    const { emailKey } = await lockProven(tx, player, provenHash);
    await replacePassword(tx, {
      accountId: player.accountId,
      emailKey,
      passwordHash,
      kept: player,
    });
  });
}
