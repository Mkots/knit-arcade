import type { BuyContinue } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { Refusal } from "../../refusal.ts";
import type { Dependencies } from "./dependencies.ts";
import { continuePrice } from "./rules.ts";
import {
  describePosting,
  hasEnded,
  type LockedSession,
  lockOwnSession,
  type OwnedOperation,
  refuseClosed,
} from "./sessions.ts";

/**
 * Charges the offered continue. The offer stays until the game has applied it, so that the Game Server goes on waiting for the
 * ticket.
 */
// [impl:game-sessions/fr-010#1]
export async function buyContinue(
  { database, accounts, wallet, clock }: Dependencies,
  { accountId, id, key, number }: OwnedOperation & BuyContinue,
): Promise<{ readonly replayed: boolean }> {
  return database.transaction().execute(async (tx) => {
    await accounts.requireActiveAccount(tx, accountId);
    const session = await lockOwnSession(tx, { accountId, id });
    const earlier = await findPurchase(tx, id, key);
    if (earlier !== undefined) {
      if (earlier === number) return { replayed: true };
      throw new Refusal(409, "idempotency_conflict", "The key was used for another continue");
    }
    if (hasEnded(session)) throw refuseClosed();
    const now = clock();
    if (!isOffered(session, number, now)) {
      throw new Refusal(409, "no_offer", "This continue is not offered now");
    }
    const price = continuePrice(session.stake);
    await wallet.post(tx, describePosting(session, `continue:${number}`, -price));
    await tx
      .insertInto("platform.game_session_continue")
      .values({ session_id: id, number, purchase_key: key, price, bought_at: now, state: "bought" })
      .execute();
    await tx
      .updateTable("platform.game_session")
      .set({ state: "active" })
      .where("id", "=", id)
      .execute();
    return { replayed: false };
  });
}

async function findPurchase(tx: Transaction, id: string, key: string): Promise<number | undefined> {
  const row = await tx
    .selectFrom("platform.game_session_continue")
    .select("number")
    .where("session_id", "=", id)
    .where("purchase_key", "=", key)
    .executeTakeFirst();
  return row?.number;
}

function isOffered(session: LockedSession, number: number, now: Date): boolean {
  const { state, offer_number: offered, offer_until: until } = session;
  return state === "awaiting_continue" && offered === number && until !== null && now < until;
}
