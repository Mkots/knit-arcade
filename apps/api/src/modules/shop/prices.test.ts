import { itemRaritySchema } from "@knit-arcade/contracts";
import { expect, it } from "vitest";

import { ITEM_COMPENSATION, ITEM_PRICES } from "./prices.ts";

// [test:shop/fr-002#1]
it("has one price in stitches for each rarity", () => {
  expect(ITEM_PRICES).toEqual({ common: 1500, rare: 5000, epic: 15_000 });
  expect(Object.keys(ITEM_PRICES)).toEqual(itemRaritySchema.options);
});

it("gives less for an item that is there already than any item costs", () => {
  expect(ITEM_COMPENSATION).toBe(500);
  expect(ITEM_COMPENSATION).toBeLessThan(Math.min(...Object.values(ITEM_PRICES)));
});
