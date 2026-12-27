import { randomUUID } from "node:crypto";

import { ownsItem } from "@knit-arcade/api/shop";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { shippedId, startShop, type TestShop } from "./shop-support.ts";
import { describePayout } from "./wallet/fixture.ts";

const GRANTED = { outcome: "granted", stitches: 0 };
const COMPENSATED = { outcome: "compensated", stitches: 500 };

let platform: TestShop;
beforeAll(async () => {
  platform = await startShop();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readStitches = async (player: string): Promise<number> =>
  (await platform.balances(player)).stitches;

// [test:shop/fr-009#1]
describe("A grant", () => {
  it("gives the item to whoever does not have it, and otherwise 500 stitches", async () => {
    const player = await platform.createPlayer();
    const item = shippedId(6);
    expect(await platform.run((tx) => ownsItem(tx, player, item))).toBe(false);
    expect(await platform.grant(player, item, "level:2027-01:5:0")).toEqual(GRANTED);
    expect(await platform.run((tx) => ownsItem(tx, player, item))).toBe(true);
    expect(await readStitches(player)).toBe(0);
    expect(await platform.grant(player, item, "level:2027-02:5:0")).toEqual(COMPENSATED);
    expect(await readStitches(player)).toBe(500);
    expect(await platform.readOwned(player)).toEqual([
      { itemId: item, source: "level", price: null },
    ]);
    expect((await platform.readLedger(player)).at(-1)).toMatchObject({
      kind: "item_compensation",
      key: `item:${player}:level:level:2027-02:5:0`,
      amount: 500,
    });
  });

  it("works for an item that was withdrawn, or is not for sale yet", async () => {
    const player = await platform.createPlayer();
    const withdrawn = await platform.addItem();
    await platform.publish(withdrawn, 2, null);
    const later = await platform.addItem({ saleStartsAt: "2028-01-01T00:00:00.000Z" });
    expect(await platform.grant(player, withdrawn, "level:1")).toEqual(GRANTED);
    expect(await platform.grant(player, later, "level:2")).toEqual(GRANTED);
  });

  it("never gives another item for a source that granted before", async () => {
    const player = await platform.createPlayer();
    await platform.grant(player, shippedId(6), "level:1");
    await expect(platform.grant(player, shippedId(7), "level:1")).rejects.toThrow("another item");
    expect(await platform.readOwned(player)).toHaveLength(1);
  });
});

// [test:shop/fr-009-given#1]
it("repeats a grant that gave the item without a compensation", async () => {
  const player = await platform.createPlayer();
  await platform.grant(player, shippedId(6), "level:1");
  expect(await platform.grant(player, shippedId(6), "level:1")).toEqual(GRANTED);
  expect(await readStitches(player)).toBe(0);
  expect(await platform.readOwned(player)).toHaveLength(1);
});

// [test:shop/fr-009-compensated#1]
it("repeats a grant that was compensated without a second compensation", async () => {
  const player = await platform.createPlayer();
  await platform.grant(player, shippedId(6), "level:1");
  await platform.grant(player, shippedId(6), "level:2");
  expect(await platform.grant(player, shippedId(6), "level:2")).toEqual(COMPENSATED);
  expect(await readStitches(player)).toBe(500);
});

// [test:shop/fr-009-starter#1]
it("compensates an item of the starter set, which everybody has", async () => {
  const player = await platform.createPlayer();
  expect(await platform.grant(player, shippedId(1), "level:1")).toEqual(COMPENSATED);
  expect(await readStitches(player)).toBe(500);
  expect(await platform.readOwned(player)).toEqual([]);
});

// [test:shop/fr-009-unknown#1]
it("fails for an item that was never accepted, together with everything around it", async () => {
  const player = await platform.createPlayer();
  const itemId = randomUUID();
  const granting = platform.run(async (tx) => {
    await platform.wallet.post(tx, describePayout(player, 50));
    await platform.shop.grantItem(tx, {
      accountId: player,
      itemId,
      source: "level",
      sourceKey: "level:1",
    });
  });
  await expect(granting).rejects.toThrow("never accepted");
  expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: 0 });
  expect(platform.logs()).toContain("grant of an unknown item");
});

// [test:shop/fr-010#1]
it("refuses to sell an item to somebody who owns it", async () => {
  const player = await platform.createPlayerWithStitches(3000);
  const item = await platform.addItem();
  await platform.buy(player, item);
  expect(await platform.buy(player, item)).toEqual({
    status: 409,
    isRepetition: false,
    code: "already_owned",
  });
  expect(await readStitches(player)).toBe(1500);
  expect(await platform.readOwned(player)).toHaveLength(1);
});

describe("A purchase and a grant of the same item at the same time", () => {
  // [test:shop/fr-010-bought#1]
  it("gives a compensation if the purchase is stored first", async () => {
    const player = await platform.createPlayerWithStitches(1500);
    const item = await platform.addItem();
    const letGo = await platform.holdWallet(player);
    // The purchase holds the account and waits for the wallet, so the grant cannot overtake it.
    const buying = platform.buy(player, item);
    await platform.untilWaiting(1);
    const granting = platform.grant(player, item, "level:1");
    await platform.untilWaiting(2);
    await letGo();
    expect((await buying).status).toBe(201);
    expect(await granting).toEqual(COMPENSATED);
    expect(await readStitches(player)).toBe(500);
    expect(await platform.readOwned(player)).toEqual([
      { itemId: item, source: "purchase", price: 1500 },
    ]);
  });

  // [test:shop/fr-010-granted#1]
  it("refuses the purchase if the grant is stored first", async () => {
    const player = await platform.createPlayerWithStitches(1500);
    const item = await platform.addItem();
    const isGranted = Promise.withResolvers<void>();
    const commit = Promise.withResolvers<void>();
    const granting = platform.run(async (tx) => {
      await platform.accounts.requireActiveAccount(tx, player);
      await platform.wallet.lockWallets(tx, [player]);
      const grant = { accountId: player, itemId: item, source: "level", sourceKey: "1" } as const;
      const outcome = await platform.shop.grantItem(tx, grant);
      isGranted.resolve();
      await commit.promise;
      return outcome;
    });
    await Promise.race([isGranted.promise, granting]);
    const buying = platform.buy(player, item);
    await platform.untilWaiting(1);
    commit.resolve();
    expect(await granting).toEqual(GRANTED);
    expect(await buying).toMatchObject({ status: 409, code: "already_owned" });
    expect(await readStitches(player)).toBe(1500);
    expect(await platform.readOwned(player)).toEqual([
      { itemId: item, source: "level", price: null },
    ]);
  });
});
