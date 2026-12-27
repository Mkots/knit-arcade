import type { AccountParticipant } from "../identity/index.ts";

/** Exports and deletes what a player collected. A new account needs nothing, because the starter set has no rows. */
// [impl:shop/fr-017#1]
export const shopParticipant: AccountParticipant = {
  name: "items",
  async closeAccount(tx, accountId) {
    await tx.deleteFrom("platform.item_grant").where("account_id", "=", accountId).execute();
    await tx.deleteFrom("platform.owned_item").where("account_id", "=", accountId).execute();
  },
  async exportAccount(tx, accountId) {
    const owned = await tx
      .selectFrom("platform.owned_item as owned")
      .innerJoin("platform.item as item", "item.id", "owned.item_id")
      .select(["item.name", "owned.acquired_at", "owned.source", "owned.price_stitches"])
      .where("owned.account_id", "=", accountId)
      .orderBy("owned.acquired_at")
      .orderBy("item.id")
      .execute();
    const compensated = await tx
      .selectFrom("platform.item_grant as given")
      .innerJoin("platform.item as item", "item.id", "given.item_id")
      .select(["item.name", "given.granted_at", "given.source"])
      .where("given.account_id", "=", accountId)
      .where("given.outcome", "=", "compensated")
      .orderBy("given.granted_at")
      .orderBy("given.source_key")
      .execute();
    return {
      owned: owned.map(({ name, acquired_at: at, source, price_stitches: price }) => ({
        name,
        acquiredAt: at.toISOString(),
        source,
        priceInStitches: price,
      })),
      compensated: compensated.map(({ name, granted_at: at, source }) => ({
        name,
        grantedAt: at.toISOString(),
        source,
      })),
    };
  },
};
