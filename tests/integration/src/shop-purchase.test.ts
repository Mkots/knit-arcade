import { randomUUID } from "node:crypto";

import { walletHistorySchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { shippedId, startShop, type TestShop } from "./shop-support.ts";
import { describeStitches } from "./wallet/fixture.ts";

const NOW = new Date("2027-01-04T18:00:00.000Z");
const SOON = new Date("2027-01-04T18:10:00.000Z");
/** No item has it. */
const UNKNOWN = "0197f2a0-0000-7000-8000-00000000000a";

let platform: TestShop;
beforeAll(async () => {
  platform = await startShop();
});
beforeEach(() => {
  platform.clock.moveTo(NOW);
  platform.switchTo("open");
});
afterAll(() => platform[Symbol.asyncDispose]());

const readStitches = async (player: string): Promise<number> =>
  (await platform.balances(player)).stitches;

/** Whatever was refused must have left nothing. */
async function expectNothingBought(player: string, stitches: number): Promise<void> {
  expect(await readStitches(player)).toBe(stitches);
  expect(await platform.readOwned(player)).toEqual([]);
  const kinds = (await platform.readLedger(player)).map(({ kind }) => kind);
  expect(kinds).not.toContain("shop_purchase");
}

// [test:shop/fr-005#1]
it("refuses an item that is not for sale, and never says why", async () => {
  const player = await platform.createPlayerWithStitches(20_000);
  const withdrawn = await platform.addItem();
  await platform.publish(withdrawn, 2, null);
  const items = [
    UNKNOWN,
    await platform.addItem({ saleStartsAt: SOON.toISOString() }),
    await platform.addItem({ saleEndsAt: "2027-01-02T00:00:00.000Z" }),
    withdrawn,
    await platform.addItem({ origin: "level", saleStartsAt: null }),
    shippedId(1),
    shippedId(6),
  ];
  for (const item of items) {
    const answer = await platform.buy(player, item);
    expect(answer).toEqual({ status: 409, isRepetition: false, code: "item_not_for_sale" });
  }
  await expectNothingBought(player, 20_000);
});

// [test:shop/fr-005-end#1]
it("sells an item until the last millisecond before its end, and not at the end", async () => {
  const [early, late] = [
    await platform.createPlayerWithStitches(1500),
    await platform.createPlayerWithStitches(1500),
  ];
  const item = await platform.addItem({ saleEndsAt: SOON.toISOString() });
  platform.clock.moveTo(new Date(SOON.getTime() - 1));
  expect((await platform.buy(early, item)).status).toBe(201);
  platform.clock.moveTo(SOON);
  expect(await platform.buy(late, item)).toMatchObject({ status: 409, code: "item_not_for_sale" });
  await expectNothingBought(late, 1500);
});

// Waiting for a lock takes time, in which a sale can end.
it("decides about the end of the sale after it waited for the account", async () => {
  const player = await platform.createPlayerWithStitches(1500);
  const item = await platform.addItem({ saleEndsAt: SOON.toISOString() });
  const isHeld = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const holding = platform.run(async (tx) => {
    await platform.accounts.requireActiveAccount(tx, player);
    isHeld.resolve();
    await release.promise;
  });
  await isHeld.promise;
  const buying = platform.buy(player, item);
  await platform.untilWaiting(1);
  platform.clock.moveTo(SOON);
  release.resolve();
  await holding;
  expect(await buying).toMatchObject({ code: "item_not_for_sale" });
  await expectNothingBought(player, 1500);
});

// [test:shop/fr-006#1]
it("moves stitches and item together, and the history of the wallet names the item", async () => {
  const player = await platform.createPlayerWithStitches(5700);
  const item = await platform.addItem({ rarity: "rare", name: { en: "Silk Moth" } });
  const key = randomUUID();
  expect(await platform.buy(player, item, { key, price: 5000 })).toEqual({
    status: 201,
    isRepetition: false,
    purchase: { itemId: item, price: 5000, stitches: 700 },
  });
  expect(await platform.readOwned(player)).toEqual([
    { itemId: item, source: "purchase", price: 5000 },
  ]);
  expect((await platform.readLedger(player)).at(-1)).toEqual({
    kind: "shop_purchase",
    key: `shop:${player}:${key}`,
    amount: -5000,
    balance: 700,
  });
  const { body } = await platform.request("GET", "/v1/wallet/transactions", { player });
  expect(walletHistorySchema.parse(body).items[0]?.subject).toEqual({
    type: "item",
    id: item,
    name: "Silk Moth",
  });
});

// [test:shop/fr-006-exact#1]
it("sells a common item for exactly 1500 stitches", async () => {
  const player = await platform.createPlayerWithStitches(1500);
  const item = await platform.addItem();
  expect(await platform.buy(player, item)).toMatchObject({ purchase: { stitches: 0 } });
  expect(await readStitches(player)).toBe(0);
});

// [test:shop/fr-006-two#1]
it("sells one of two items that are bought at the same time with the stitches for one", async () => {
  const player = await platform.createPlayerWithStitches(1500);
  const items = [await platform.addItem(), await platform.addItem()];
  const answers = await Promise.all(items.map((item) => platform.buy(player, item)));
  expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
  expect(answers.find(({ status }) => status === 409)).toMatchObject({
    code: "insufficient_balance",
    details: { missing: 1500 },
  });
  expect(await readStitches(player)).toBe(0);
  expect(await platform.readOwned(player)).toHaveLength(1);
});

// [test:shop/fr-006-refused#1]
describe("A purchase is refused without a change", () => {
  it("for a guest", async () => {
    const item = await platform.addItem();
    expect(await platform.buy(undefined, item)).toMatchObject({
      status: 401,
      code: "sign_in_required",
    });
  });

  it("for a blocked player", async () => {
    const player = await platform.createPlayerWithStitches(1500);
    await platform.block(player);
    expect(await platform.buy(player, await platform.addItem())).toMatchObject({
      status: 403,
      code: "account_blocked",
    });
    await expectNothingBought(player, 1500);
  });

  it("for a deleted account", async () => {
    const player = await platform.createPlayer();
    await platform.run((tx) => platform.wallet.walletParticipant.closeAccount(tx, player));
    await platform.database
      .updateTable("platform.account")
      .set({
        closed_at: platform.clock(),
        email: null,
        email_key: null,
        nickname: null,
        nickname_key: null,
        password_hash: null,
        registered_at: null,
      })
      .where("id", "=", player)
      .execute();
    expect((await platform.buy(player, await platform.addItem())).status).toBe(401);
    expect(await platform.readOwned(player)).toEqual([]);
  });

  it("for a player with too few stitches, who learns how many are missing", async () => {
    const player = await platform.createPlayerWithStitches(1499);
    expect(await platform.buy(player, await platform.addItem())).toEqual({
      status: 409,
      isRepetition: false,
      code: "insufficient_balance",
      details: { missing: 1 },
    });
    await expectNothingBought(player, 1499);
  });
});

it("refuses a request without a key, a price or a valid item", async () => {
  const player = await platform.createPlayerWithStitches(1500);
  const path = `/v1/shop/${await platform.addItem()}/purchase`;
  const key = randomUUID();
  const attempts = [
    platform.request("POST", path, { player, body: { price: 1500 } }),
    platform.request("POST", path, { player, key: "again", body: { price: 1500 } }),
    platform.request("POST", path, { player, key }),
    platform.request("POST", path, { player, key, body: { price: 0 } }),
    platform.request("POST", path, { player, key, body: { price: "1500" } }),
    platform.request("POST", "/v1/shop/otter/purchase", { player, key, body: { price: 1500 } }),
  ];
  for (const answer of await Promise.all(attempts)) {
    expect(answer).toMatchObject({ status: 400, body: { error: { code: "invalid_request" } } });
  }
  await expectNothingBought(player, 1500);
});

// [test:shop/fr-007#1]
it("answers a repeated purchase like the first time, and takes the price once", async () => {
  const player = await platform.createPlayerWithStitches(4000);
  const item = await platform.addItem();
  const key = randomUUID();
  const first = await platform.buy(player, item, { key });
  // The answer has the balance of then, and not that of now.
  await platform.post(describeStitches(player, 100));
  const repetitions = await Promise.all([1, 2, 3].map(() => platform.buy(player, item, { key })));
  for (const repetition of repetitions) {
    expect(repetition).toEqual({ status: 200, isRepetition: true, purchase: first.purchase });
  }
  expect(await readStitches(player)).toBe(2600);
  expect(await platform.readOwned(player)).toHaveLength(1);
});

// [test:shop/fr-007-ended#1]
it("answers a repetition also after the sale has ended and the item was withdrawn", async () => {
  const player = await platform.createPlayerWithStitches(1500);
  const item = await platform.addItem({ saleEndsAt: SOON.toISOString() });
  const key = randomUUID();
  const { purchase } = await platform.buy(player, item, { key });
  platform.clock.moveTo(SOON);
  await platform.publish(item, 2, null);
  expect(await platform.buy(player, item, { key })).toEqual({
    status: 200,
    isRepetition: true,
    purchase,
  });
  expect(await readStitches(player)).toBe(0);
});

// [test:shop/fr-007-conflict#1]
it("refuses the operation of a purchase for another item or another price", async () => {
  const player = await platform.createPlayerWithStitches(9000);
  const [item, other] = [await platform.addItem(), await platform.addItem()];
  const key = randomUUID();
  await platform.buy(player, item, { key });
  const conflict = { status: 409, code: "idempotency_conflict" };
  expect(await platform.buy(player, other, { key })).toMatchObject(conflict);
  expect(await platform.buy(player, item, { key, price: 5000 })).toMatchObject(conflict);
  expect(await readStitches(player)).toBe(7500);
  expect(await platform.readOwned(player)).toHaveLength(1);
  // The key belongs to this player alone.
  const stranger = await platform.createPlayerWithStitches(1500);
  expect((await platform.buy(stranger, other, { key })).status).toBe(201);
});

// [test:shop/fr-007-again#1]
it("decides again about a refused purchase, as soon as the stitches are there", async () => {
  const player = await platform.createPlayerWithStitches(1000);
  const item = await platform.addItem();
  const key = randomUUID();
  expect(await platform.buy(player, item, { key })).toMatchObject({ details: { missing: 500 } });
  await platform.post(describeStitches(player, 500));
  expect(await platform.buy(player, item, { key })).toMatchObject({
    status: 201,
    isRepetition: false,
  });
});

// [test:shop/fr-008#1]
it("refuses a price that is not the one of now, and names it", async () => {
  const player = await platform.createPlayerWithStitches(9000);
  const item = await platform.addItem({ rarity: "rare" });
  for (const price of [1500, 4999, 5001]) {
    expect(await platform.buy(player, item, { price })).toEqual({
      status: 409,
      isRepetition: false,
      code: "price_changed",
      details: { price: 5000 },
    });
  }
  await expectNothingBought(player, 9000);
});

it("checks the rules in the order of the contract", async () => {
  const poor = await platform.createPlayer();
  const item = await platform.addItem();
  expect(await platform.buy(poor, item, { price: 1 })).toMatchObject({ code: "price_changed" });
  const owner = await platform.createPlayerWithStitches(1500);
  await platform.buy(owner, item);
  expect(await platform.buy(owner, item)).toMatchObject({ code: "already_owned" });
  platform.switchTo("closed");
  expect(await platform.buy(poor, UNKNOWN)).toMatchObject({ code: "part_closed" });
});

// `test:shop/fr-018` and `fr-018-running` belong here, as soon as an administrator can really switch purchases off (023).
describe("While purchases are switched off", () => {
  it("only new purchases are refused", async () => {
    const player = await platform.createPlayerWithStitches(3000);
    const [bought, other] = [await platform.addItem(), await platform.addItem()];
    const key = randomUUID();
    await platform.buy(player, bought, { key });
    platform.switchTo("closed");
    expect(await platform.buy(player, other)).toMatchObject({ status: 503, code: "part_closed" });
    expect(await platform.buy(player, bought, { key })).toMatchObject({ isRepetition: true });
    const { open, stitches, items } = await platform.readShop(player);
    expect([open, stitches]).toEqual([false, 1500]);
    expect(items.map(({ id }) => id)).toContain(other);
    expect(await platform.grant(player, other, "level:closed")).toMatchObject({
      outcome: "granted",
    });
    expect((await platform.readCollection(player)).map(({ id }) => id)).toContain(other);
    expect(await readStitches(player)).toBe(1500);
  });

  it("a purchase that is processed at this moment is completed", async () => {
    const player = await platform.createPlayerWithStitches(3000);
    const [running, next] = [await platform.addItem(), await platform.addItem()];
    const letGo = await platform.holdWallet(player);
    const buying = platform.buy(player, running);
    await platform.untilWaiting(1);
    platform.switchTo("closed");
    await letGo();
    expect((await buying).status).toBe(201);
    expect(await platform.buy(player, next)).toMatchObject({ code: "part_closed" });
    expect(await readStitches(player)).toBe(1500);
  });
});
