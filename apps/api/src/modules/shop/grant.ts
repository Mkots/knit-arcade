import type { Transaction } from "@knit-arcade/database";

import type { ShopOptions } from "./dependencies.ts";
import { itemsById } from "./items.ts";
import { ITEM_COMPENSATION } from "./prices.ts";

type GrantDependencies = Pick<ShopOptions, "clock" | "logger" | "post">;

export interface ItemGrant {
  readonly accountId: string;
  readonly itemId: string;
  readonly source: "level";
  /** Names the cause within its source. Each one grants once. */
  readonly sourceKey: string;
}

export interface GrantOutcome {
  readonly outcome: "granted" | "compensated";
  /** What the player got in place of the item. */
  readonly stitches: number;
}

/**
 * Gives a player an item, or stitches if they have it. The caller holds the locks of the account and then of the wallet, and undoes its
 * whole transaction if this throws.
 */
// [impl:shop/fr-009#1]
export async function grantItem(
  tx: Transaction,
  dependencies: GrantDependencies,
  grant: ItemGrant,
): Promise<GrantOutcome> {
  const { clock, logger, post } = dependencies;
  const { accountId, itemId, source, sourceKey } = grant;
  const earlier = await findGrant(tx, grant);
  if (earlier !== undefined) return earlier;

  const item = (await itemsById(tx, [itemId])).get(itemId);
  if (item === undefined) {
    logger.error({ item: itemId, source }, "grant of an unknown item");
    throw new Error(`The item ${itemId} was never accepted`);
  }
  const now = clock();
  const isNew = item.origin !== "starter" && (await takeItem(tx, grant, now));
  let transactionId: string | null = null;
  if (!isNew) {
    const posted = await post(tx, {
      key: `item:${accountId}:${source}:${sourceKey}`,
      kind: "item_compensation",
      reference: { type: "item", id: itemId },
      postings: [
        { side: "issuance", currency: "stitches", amount: -ITEM_COMPENSATION },
        { side: "player", accountId, currency: "stitches", amount: ITEM_COMPENSATION },
      ],
    });
    ({ transactionId } = posted);
    logger.info({ item: itemId, source }, "item compensated");
  }
  const outcome = isNew ? "granted" : "compensated";
  await tx
    .insertInto("platform.item_grant")
    .values({
      account_id: accountId,
      source,
      source_key: sourceKey,
      item_id: itemId,
      outcome,
      ledger_transaction_id: transactionId,
      granted_at: now,
    })
    .execute();
  return describeOutcome(outcome);
}

const describeOutcome = (outcome: GrantOutcome["outcome"]): GrantOutcome => ({
  outcome,
  stitches: outcome === "compensated" ? ITEM_COMPENSATION : 0,
});

async function findGrant(
  tx: Transaction,
  { accountId, itemId, source, sourceKey }: ItemGrant,
): Promise<GrantOutcome | undefined> {
  const row = await tx
    .selectFrom("platform.item_grant")
    .select(["item_id", "outcome"])
    .where("account_id", "=", accountId)
    .where("source", "=", source)
    .where("source_key", "=", sourceKey)
    .executeTakeFirst();
  if (row === undefined) return undefined;
  if (row.item_id !== itemId) throw new Error(`${source} ${sourceKey} granted another item before`);
  return describeOutcome(row.outcome === "granted" ? "granted" : "compensated");
}

/** Stores the item, or says that the player has it. The key of the table decides, also against a purchase. */
// [impl:shop/fr-010#1]
async function takeItem(
  tx: Transaction,
  { accountId, itemId, source }: ItemGrant,
  now: Date,
): Promise<boolean> {
  const inserted = await tx
    .insertInto("platform.owned_item")
    .values({ account_id: accountId, item_id: itemId, acquired_at: now, source })
    .onConflict((conflict) => conflict.columns(["account_id", "item_id"]).doNothing())
    .returning("item_id")
    .executeTakeFirst();
  return inserted !== undefined;
}
