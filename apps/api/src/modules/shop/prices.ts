/** What an item costs in stitches. The rarity alone decides, and there is no price in beads. */
// [impl:shop/fr-002#1]
export const ITEM_PRICES = { common: 1500, rare: 5000, epic: 15_000 } as const;

/** The stitches for an item that its player has already. */
export const ITEM_COMPENSATION = 500;
