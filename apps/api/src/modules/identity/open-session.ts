import type { Account } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { Player } from "../../environment.ts";
import { lockRow, readAccount, refuseBlocked } from "./accounts.ts";
import type { Dependencies } from "./dependencies.ts";
import { describeNetwork } from "./limits.ts";
import { startSession } from "./sign-in-sessions.ts";

export interface SignedIn {
  readonly account: Account;
  /** The proof of the session, for the browser only. */
  readonly token: string;
}

interface Opening {
  readonly accountId: string;
  /** The stored hash against which the password was checked. */
  readonly checkedHash: string;
  /** Replaces the stored hash, whose parameters are outdated. */
  readonly newHash?: string | undefined;
  readonly replaced: Player | undefined;
}

/**
 * Starts a session after the password was found to be right. Returns nothing if the password was changed or the account
 * deleted meanwhile, and refuses while a block is in force.
 */
export async function openSession(
  { database, clock, random }: Dependencies,
  { accountId, checkedHash, newHash, replaced }: Opening,
): Promise<SignedIn | undefined> {
  return database.transaction().execute(async (tx) => {
    const account = await lockRow(tx, accountId);
    if (account?.passwordHash !== checkedHash) return undefined;
    const now = clock();
    await refuseBlocked(tx, accountId, now);
    if (newHash !== undefined) {
      await tx
        .updateTable("platform.account")
        .set({ password_hash: newHash })
        .where("id", "=", accountId)
        .execute();
    }
    const token = await startSession(tx, { accountId, now, random, replaced });
    return { account: await requireAccount(tx, accountId), token };
  });
}

/** Reads an account that this transaction created or locked. */
export async function requireAccount(tx: Transaction, accountId: string): Promise<Account> {
  const account = await readAccount(tx, accountId);
  if (account === undefined) throw new Error("A locked account is missing");
  return account;
}

/** Counts a failed sign-in in advance, so that parallel guesses do not pass the limits. */
export function countSignIn(
  { limits }: Dependencies,
  emailKey: string,
  clientAddress: string,
): ReturnType<Dependencies["limits"]["attempt"]> {
  const network = describeNetwork(clientAddress);
  return limits.attempt(["signInAddress", `${emailKey} ${network}`], ["signInNetwork", network]);
}
