import type { FieldError } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { Player } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { type LockedAccount, lockRow, signInRequired } from "./accounts.ts";
import type { Dependencies } from "./dependencies.ts";
import { countCharacters, MAX_PASSWORD_LENGTH } from "./password-rules.ts";
import { hasSession } from "./sign-in-sessions.ts";

const FIELD = "currentPassword";

/** Only refuses what no account can have. A short one is a wrong password like any other. */
export function checkCurrentPasswordField(password: string): FieldError[] {
  if (password === "") return [{ field: FIELD, rule: "required" }];
  if (countCharacters(password) > MAX_PASSWORD_LENGTH) return [{ field: FIELD, rule: "too_long" }];
  return [];
}

function invalidCredentials(): Refusal {
  return new Refusal(422, "invalid_credentials", "The current password is wrong");
}

/**
 * Lets a player prove the password again, and returns the stored hash against which it was checked. Only a wrong one counts for
 * the limit.
 */
export async function proveCurrentPassword(
  { database, passwords, limits }: Dependencies,
  { accountId }: Player,
  password: string,
): Promise<string> {
  const attempt = await limits.attempt(["currentPassword", accountId]);
  let isWrong = false;
  try {
    const account = await database
      .selectFrom("platform.account")
      .select("password_hash")
      .where("id", "=", accountId)
      .executeTakeFirst();
    const stored = account?.password_hash ?? undefined;
    if (stored === undefined) throw signInRequired();
    isWrong = !(await passwords.verify(password, stored));
    if (isWrong) throw invalidCredentials();
    return stored;
  } finally {
    if (!isWrong) await attempt.giveBack();
  }
}

/**
 * Locks the account of a player whose password was proven. Refuses if the session has ended since the request began, for example
 * because of a block, or if the password was replaced.
 */
export async function lockProven(
  tx: Transaction,
  player: Player,
  provenHash: string,
): Promise<LockedAccount> {
  const account = await lockPlayer(tx, player);
  if (account.passwordHash !== provenHash) throw invalidCredentials();
  return account;
}

/** Locks the account of a player whose session has not ended since the request began. */
export async function lockPlayer(tx: Transaction, player: Player): Promise<LockedAccount> {
  const account = await lockRow(tx, player.accountId);
  if (account === undefined || !(await hasSession(tx, player))) throw signInRequired();
  return account;
}
