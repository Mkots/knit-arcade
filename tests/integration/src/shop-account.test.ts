import { shopParticipant } from "@knit-arcade/api/shop";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startShop, type TestShop } from "./shop-support.ts";

let platform: TestShop;
beforeAll(async () => {
  platform = await startShop();
});
afterAll(() => platform[Symbol.asyncDispose]());

const exportItems = (player: string): Promise<unknown> =>
  platform.run((tx) => Promise.resolve(shopParticipant.exportAccount?.(tx, player)));

const countGrants = async (player: string): Promise<number> => {
  const rows = await platform.database
    .selectFrom("platform.item_grant")
    .select("source_key")
    .where("account_id", "=", player)
    .execute();
  return rows.length;
};

// [test:shop/fr-017#1]
it("exports the items of an account, and removes them when it is deleted", async () => {
  const [player, other] = [
    await platform.createPlayerWithStitches(5000),
    await platform.createPlayerWithStitches(5000),
  ];
  const otter = await platform.addItem();
  const reward = await platform.addItem({
    name: { en: "Tiny Loom" },
    origin: "level",
    saleStartsAt: null,
  });
  await platform.buy(player, otter);
  await platform.buy(other, otter);
  platform.clock.moveBy(60_000);
  await platform.grant(player, reward, "level:1");
  platform.clock.moveBy(60_000);
  await platform.grant(player, otter, "level:2");

  expect(await exportItems(player)).toEqual({
    owned: [
      {
        name: { en: "Pocket Otter" },
        acquiredAt: "2027-01-04T18:00:00.000Z",
        source: "purchase",
        priceInStitches: 1500,
      },
      {
        name: { en: "Tiny Loom" },
        acquiredAt: "2027-01-04T18:01:00.000Z",
        source: "level",
        priceInStitches: null,
      },
    ],
    compensated: [
      { name: { en: "Pocket Otter" }, grantedAt: "2027-01-04T18:02:00.000Z", source: "level" },
    ],
  });

  const ledger = await platform.readLedger(player);
  await platform.run((tx) => shopParticipant.closeAccount(tx, player));
  expect(await platform.readOwned(player)).toEqual([]);
  expect(await countGrants(player)).toBe(0);
  expect(await exportItems(player)).toEqual({ owned: [], compensated: [] });
  // The ledger keeps what happened, and nobody else loses anything.
  expect(await platform.readLedger(player)).toEqual(ledger);
  expect(await platform.readOwned(other)).toHaveLength(1);
});
