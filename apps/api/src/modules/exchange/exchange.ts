import type { Exchange } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { Posted } from "../wallet/index.ts";
import { readExchangeDay, requireRest } from "./daily-limit.ts";
import type { ExchangeOptions } from "./dependencies.ts";
import { otherContent, outdatedQuote } from "./refusals.ts";
import { beadsFor } from "./rules.ts";

type ExchangeDependencies = Omit<ExchangeOptions, "database" | "prices">;

interface ExchangeOrder {
  readonly accountId: string;
  /** The key of one intent of the player. */
  readonly requestKey: string;
  /** An amount that the rules allow. */
  readonly stitches: number;
  /** What the player saw. */
  readonly beads: number;
}

/**
 * Turns stitches into beads, in the transaction of the caller. Everything that is refused is thrown, so nothing of it stays. There is no
 * function for the other direction, and no event from which another reward could follow.
 */
// [impl:currency-exchange/fr-005#1]
// [impl:currency-exchange/fr-012#1]
export async function exchangeStitches(
  tx: Transaction,
  dependencies: ExchangeDependencies,
  order: ExchangeOrder,
): Promise<Exchange & { readonly replayed: boolean }> {
  const { clock, requireActiveAccount, requirePartOpen, lockWallets } = dependencies;
  const { accountId, requestKey, stitches, beads } = order;
  // [impl:currency-exchange/fr-010#1]
  await requireActiveAccount(tx, accountId);
  // Before everything that may have changed since the first time: the switch, the rate and the day.
  if (await wasCarriedOut(tx, order)) return postExchange(tx, dependencies, order);

  // [impl:currency-exchange/fr-014#1]
  await requirePartOpen(tx, "exchange");
  // [impl:currency-exchange/fr-007#1]
  const inForce = beadsFor(stitches);
  if (beads !== inForce) throw outdatedQuote(inForce);

  await lockWallets(tx, [accountId]);
  // Read only now. Whoever waited for the lock before midnight may get it afterwards.
  const now = clock();
  const today = await readExchangeDay(tx, accountId, now);
  requireRest(today, stitches);
  const exchange = await postExchange(tx, dependencies, order);
  await tx
    .insertInto("platform.currency_exchange")
    .values({
      transaction_id: exchange.transactionId,
      account_id: accountId,
      request_key: requestKey,
      day: today.day,
      stitches,
      beads,
      created_at: now,
    })
    .execute();
  return exchange;
}

/** Whether the key belongs to an exchange, which then has to have the same content. */
// [impl:currency-exchange/fr-006#1]
async function wasCarriedOut(
  tx: Transaction,
  { accountId, requestKey, stitches, beads }: ExchangeOrder,
): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.currency_exchange")
    .select(["stitches", "beads"])
    .where("account_id", "=", accountId)
    .where("request_key", "=", requestKey)
    .executeTakeFirst();
  if (row === undefined) return false;
  if (row.stitches !== stitches || row.beads !== beads) throw otherContent();
  return true;
}

/** Moves both currencies at once. For a key that the ledger knows, it moves nothing and has the balances of the first time. */
// [impl:currency-exchange/fr-003#1]
async function postExchange(
  tx: Transaction,
  { post }: ExchangeDependencies,
  { accountId, requestKey, stitches, beads }: ExchangeOrder,
): Promise<Exchange & Pick<Posted, "replayed">> {
  const { transactionId, replayed, balancesAfter } = await post(tx, {
    key: `exchange:${accountId}:${requestKey}`,
    kind: "exchange",
    reference: { type: "exchange", id: requestKey },
    postings: [
      { side: "player", accountId, currency: "stitches", amount: -stitches },
      { side: "sink", currency: "stitches", amount: stitches },
      { side: "issuance", currency: "beads", amount: -beads },
      { side: "player", accountId, currency: "beads", amount: beads },
    ],
  });
  if (balancesAfter.stitches === undefined || balancesAfter.beads === undefined) {
    throw new Error("An exchange did not change both balances");
  }
  return {
    transactionId,
    stitches,
    beads,
    balancesAfter: { stitches: balancesAfter.stitches, beads: balancesAfter.beads },
    replayed,
  };
}
