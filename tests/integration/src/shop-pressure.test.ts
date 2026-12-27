import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startShop, type TestShop } from "./shop-support.ts";

let platform: TestShop;
beforeAll(async () => {
  platform = await startShop();
});
afterAll(() => platform[Symbol.asyncDispose]());

// [test:shop/sc-001#1]
it("sells an item once to a player who sends twenty purchases at the same time", async () => {
  const player = await platform.createPlayerWithStitches(50_000);
  const item = await platform.addItem();
  const letGo = await platform.holdWallet(player);
  const buying = Array.from({ length: 20 }, () => platform.buy(player, item));
  // Those who have a connection wait for each other now.
  await platform.untilWaiting(2);
  await letGo();
  const answers = await Promise.all(buying);
  expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
  expect(answers.filter(({ code }) => code === "already_owned")).toHaveLength(19);
  expect(await platform.balances(player)).toMatchObject({ stitches: 48_500 });
  expect(await platform.readOwned(player)).toHaveLength(1);
  const debits = (await platform.readLedger(player)).filter(({ kind }) => kind === "shop_purchase");
  expect(debits).toHaveLength(1);
});

// [test:shop/sc-003#1]
describe("No purchase touches beads", () => {
  it("whatever is bought, refused or repeated", async () => {
    const player = await platform.createPlayerWithStitches(25_000);
    const texts: string[] = [];
    const key = "0197f2a0-0000-7000-8000-0000000000aa";
    for (const [rarity, price] of [
      ["common", 1500],
      ["rare", 5000],
      ["epic", 15_000],
    ] as const) {
      const item = await platform.addItem({ rarity });
      texts.push(JSON.stringify(await platform.buy(player, item, { price })));
    }
    const item = await platform.addItem();
    for (const player2 of [player, player, undefined]) {
      texts.push(JSON.stringify(await platform.buy(player2, item, { key })));
    }
    texts.push(
      JSON.stringify(
        await platform.buy(player, await platform.addItem({ rarity: "epic" }), { price: 15_000 }),
      ),
    );
    for (const path of ["/v1/shop", "/v1/inventory"]) {
      texts.push(JSON.stringify((await platform.request("GET", path, { player })).body));
    }
    expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: 2000 });
    expect(texts.join("\n")).not.toMatch(/bead/i);
    const { rows } = await platform.database
      .selectFrom("platform.ledger_posting as posting")
      .innerJoin("platform.ledger_transaction as recorded", "recorded.id", "posting.transaction_id")
      .select("posting.currency")
      .distinct()
      .where("recorded.kind", "in", ["shop_purchase", "item_compensation"])
      .execute()
      .then((found) => ({ rows: found }));
    expect(rows).toEqual([{ currency: "stitches" }]);
  });
});
