import type { RefillAnswer, RefillState, Wallet } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { Refusal } from "../../refusal.ts";
import { startOfNextDay, toDay } from "../../utc-day.ts";
import { postTransaction } from "./post.ts";
import { type Balances, balances, lockWallets, toNumber } from "./wallets.ts";

export const BELOW_BEADS = 10;
export const FILLS_UP_TO = 500;

export interface RefillDependencies {
  readonly clock: () => Date;
  /** Locks the account, so that a refill and the start of a paid session follow each other. */
  readonly requireActiveAccount: (tx: Transaction, accountId: string) => Promise<unknown>;
  /** Whether a paid session is neither settled nor refunded, so that the balance is not final. */
  readonly hasOpenSessions: (
    tx: Transaction,
    search: { readonly accountId: string },
  ) => Promise<boolean>;
}

interface Circumstances extends Balances {
  readonly state: RefillState;
}

/** What the player sees now. It takes no lock, so only the request itself decides. */
export async function readWallet(
  tx: Transaction,
  dependencies: RefillDependencies,
  accountId: string,
): Promise<Wallet> {
  const now = dependencies.clock();
  const { beads, stitches, state } = await judge(tx, dependencies, accountId, now);
  return {
    beads,
    stitches,
    refill: {
      state,
      belowBeads: BELOW_BEADS,
      fillsUpTo: FILLS_UP_TO,
      nextAt: state === "used_today" ? startOfNextDay(now) : null,
    },
  };
}

/** Raises the balance of a player who has almost nothing left, once on each day in UTC. */
// [impl:wallet/fr-010#2]
export async function refill(
  tx: Transaction,
  dependencies: RefillDependencies,
  { accountId, key }: { readonly accountId: string; readonly key: string },
): Promise<RefillAnswer & { readonly replayed: boolean }> {
  await dependencies.requireActiveAccount(tx, accountId);
  const earlier = await findRefill(tx, accountId, key);
  if (earlier !== undefined) return { ...earlier, replayed: true };

  await lockWallets(tx, [accountId]);
  // Read only now. Whoever waited for the lock before midnight may get it afterwards.
  const now = dependencies.clock();
  const { beads, state } = await judge(tx, dependencies, accountId, now);
  if (state !== "available") throw refuseRefill(state, now);

  const day = toDay(now);
  const added = FILLS_UP_TO - beads;
  const { transactionId } = await postTransaction(tx, () => now, {
    key: `refill:${accountId}:${day}`,
    kind: "daily_refill",
    reference: { type: "day", id: day },
    postings: [
      { side: "issuance", currency: "beads", amount: -added },
      { side: "player", accountId, currency: "beads", amount: added },
    ],
  });
  await tx
    .insertInto("platform.wallet_refill")
    .values({ account_id: accountId, day, request_key: key, transaction_id: transactionId })
    .execute();
  return { added, beads: FILLS_UP_TO, transactionId, replayed: false };
}

async function findRefill(
  tx: Transaction,
  accountId: string,
  key: string,
): Promise<RefillAnswer | undefined> {
  const row = await tx
    .selectFrom("platform.wallet_refill as refill")
    .innerJoin(
      "platform.ledger_posting as posting",
      "posting.transaction_id",
      "refill.transaction_id",
    )
    .select(["refill.transaction_id", "posting.amount", "posting.balance_after"])
    .where("refill.account_id", "=", accountId)
    .where("refill.request_key", "=", key)
    .where("posting.side", "=", "player")
    .executeTakeFirst();
  if (row === undefined) return undefined;
  // The balance of then, because a refill can have had another size.
  const beads = row.balance_after === null ? FILLS_UP_TO : toNumber(row.balance_after);
  return { added: toNumber(row.amount), beads, transactionId: row.transaction_id };
}

/** The first reason against a refill, in the order of the contract. */
async function judge(
  tx: Transaction,
  { hasOpenSessions }: RefillDependencies,
  accountId: string,
  now: Date,
): Promise<Circumstances> {
  const current = await balances(tx, accountId);
  if (await isUsed(tx, accountId, now)) return { ...current, state: "used_today" };
  if (await hasOpenSessions(tx, { accountId })) return { ...current, state: "open_session" };
  return { ...current, state: current.beads < BELOW_BEADS ? "available" : "balance_sufficient" };
}

// [impl:wallet/fr-011#1]
async function isUsed(tx: Transaction, accountId: string, now: Date): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.wallet_refill")
    .select("transaction_id")
    .where("account_id", "=", accountId)
    .where("day", "=", sql<Date>`${toDay(now)}::date`)
    .executeTakeFirst();
  return row !== undefined;
}

function refuseRefill(state: Exclude<RefillState, "available">, now: Date): Refusal {
  const logged = { kind: "daily_refill" };
  switch (state) {
    case "used_today":
      return new Refusal(409, "refill_used_today", "The refill of today was used", {
        details: { nextAt: startOfNextDay(now) },
        logged,
      });
    case "open_session":
      return new Refusal(409, "refill_open_session", "A paid session is open", { logged });
    case "balance_sufficient":
      return new Refusal(409, "refill_balance_sufficient", "The balance is not low enough", {
        details: { belowBeads: BELOW_BEADS },
        logged,
      });
  }
}
