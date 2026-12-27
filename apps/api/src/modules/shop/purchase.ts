import type { Purchase } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { Refusal } from "../../refusal.ts";
import type { ShopOptions } from "./dependencies.ts";
import { findItemsForSale } from "./items.ts";
import { ITEM_PRICES } from "./prices.ts";

type PurchaseDependencies = Omit<ShopOptions, "database" | "mediaUrl" | "webOrigin" | "logger">;

interface PurchaseOrder {
  readonly accountId: string;
  readonly itemId: string;
  /** The key of one intent of the player. */
  readonly operationId: string;
  /** What the player saw. */
  readonly price: number;
}

/**
 * Turns stitches into an item, in the transaction of the caller. Everything that is refused is thrown, so nothing of it stays, and the
 * same operation is decided again the next time.
 */
// [impl:shop/fr-006#1]
export async function buyItem(
  tx: Transaction,
  dependencies: PurchaseDependencies,
  order: PurchaseOrder,
): Promise<Purchase & { readonly replayed: boolean }> {
  const { clock, requireActiveAccount, requirePartOpen, lockWallets, post } = dependencies;
  const { accountId, itemId, operationId } = order;
  await requireActiveAccount(tx, accountId);
  // Read only now. Whoever waited for the lock may have missed the end of the sale.
  const now = clock();
  const earlier = await findPurchase(tx, order);
  if (earlier !== undefined) return { ...earlier, replayed: true };

  // [impl:shop/fr-018#1]
  await requirePartOpen(tx, "shop");
  const price = await readPrice(tx, order, now);
  // From here on, no grant and no other debit of this player can happen.
  await lockWallets(tx, [accountId]);
  if (await hasRow(tx, order)) throw alreadyOwned();
  await requireStitches(tx, dependencies, { accountId, price });

  const { transactionId, balancesAfter } = await post(tx, {
    key: `shop:${accountId}:${operationId}`,
    kind: "shop_purchase",
    reference: { type: "item", id: itemId },
    postings: [
      { side: "player", accountId, currency: "stitches", amount: -price },
      { side: "sink", currency: "stitches", amount: price },
    ],
  });
  const { stitches } = balancesAfter;
  if (stitches === undefined) throw new Error("A purchase did not change the stitches");
  const inserted = await tx
    .insertInto("platform.owned_item")
    .values({
      account_id: accountId,
      item_id: itemId,
      acquired_at: now,
      source: "purchase",
      operation_id: operationId,
      price_stitches: price,
      balance_after: stitches,
      ledger_transaction_id: transactionId,
    })
    .onConflict((conflict) => conflict.columns(["account_id", "item_id"]).doNothing())
    .returning("item_id")
    .executeTakeFirst();
  // Only possible if a caller of `grantItem` forgot its locks. The debit is undone with it.
  if (inserted === undefined) throw alreadyOwned();
  return { itemId, price, stitches, replayed: false };
}

/** The first answer to an operation that succeeded, whatever happened to the item since then. */
// [impl:shop/fr-007#1]
async function findPurchase(
  tx: Transaction,
  { accountId, operationId, itemId, price }: PurchaseOrder,
): Promise<Purchase | undefined> {
  const row = await tx
    .selectFrom("platform.owned_item")
    .select(["item_id", "price_stitches", "balance_after"])
    .where("account_id", "=", accountId)
    .where("operation_id", "=", operationId)
    .executeTakeFirst();
  if (row === undefined) return undefined;
  if (row.item_id !== itemId || row.price_stitches !== price || row.balance_after === null) {
    throw new Refusal(409, "idempotency_conflict", "The key belongs to another purchase");
  }
  return { itemId, price, stitches: row.balance_after };
}

/** The price now, if the item is for sale now and the player saw this price. */
async function readPrice(
  tx: Transaction,
  { itemId, price: seen }: PurchaseOrder,
  now: Date,
): Promise<number> {
  // [impl:shop/fr-005#1]
  const [item] = await findItemsForSale(tx, { now, itemId });
  if (item === undefined) {
    // The same for every reason, so that nobody finds out what is going to be sold.
    throw new Refusal(409, "item_not_for_sale", "The item is not for sale");
  }
  const price = ITEM_PRICES[item.rarity];
  // [impl:shop/fr-008#1]
  if (price !== seen) {
    throw new Refusal(409, "price_changed", "The price is another one now", { details: { price } });
  }
  return price;
}

async function hasRow(tx: Transaction, { accountId, itemId }: PurchaseOrder): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.owned_item")
    .select("item_id")
    .where("account_id", "=", accountId)
    .where("item_id", "=", itemId)
    .executeTakeFirst();
  return row !== undefined;
}

async function requireStitches(
  tx: Transaction,
  { balances }: PurchaseDependencies,
  { accountId, price }: { readonly accountId: string; readonly price: number },
): Promise<void> {
  const { stitches } = await balances(tx, accountId);
  if (stitches >= price) return;
  throw new Refusal(409, "insufficient_balance", "The balance is too low", {
    details: { missing: price - stitches },
  });
}

function alreadyOwned(): Refusal {
  return new Refusal(409, "already_owned", "The player owns the item");
}
