import { randomUUID } from "node:crypto";

import { checkProperty, timeLimit } from "@knit-arcade/properties";
import { array, boolean, constant, constantFrom, integer, nat, oneof, record } from "fast-check";
import { afterAll, beforeAll, expect, it } from "vitest";

import { findBreaches } from "./properties/invariants.ts";
import { describeItem, type PurchaseAnswer, startShop, type TestShop } from "./shop-support.ts";
import { describeStitches } from "./wallet/fixture.ts";

const SEQUENCES = 1000;
const PRICES = { common: 1500, rare: 5000, epic: 15_000 } as const;
const RARITIES = ["common", "common", "rare", "epic"] as const;

let platform: TestShop;
/** The same items in every sequence, each with the number of its version. */
const items: { readonly id: string; version: number; isForSale: boolean }[] = [];
beforeAll(async () => {
  platform = await startShop();
  for (const rarity of RARITIES) {
    items.push({ id: await platform.addItem({ rarity }), version: 1, isForSale: true });
  }
});
afterAll(() => platform[Symbol.asyncDispose]());

const item = nat(RARITIES.length - 1);
/** Few keys, so that many operations repeat an earlier one or contradict it. */
const key = nat(5);
const step = oneof(
  { weight: 4, arbitrary: record({ name: constant("buy"), item, key }) },
  { weight: 3, arbitrary: record({ name: constant("grant"), item, key }) },
  {
    weight: 2,
    arbitrary: record({ name: constant("earn"), amount: integer({ min: 1, max: 8000 }) }),
  },
  { weight: 1, arbitrary: record({ name: constantFrom("publish"), item, isForSale: boolean() }) },
  { weight: 1, arbitrary: record({ name: constant("buy and grant"), item, key }) },
);
type Step = Parameters<Parameters<typeof step.map>[0]>[0];

/** What has to come out for one player by the rules of the specification. */
interface Expected {
  stitches: number;
  readonly owned: Map<number, "purchase" | "level">;
  readonly purchases: Map<number, number>;
  readonly grants: Map<number, { readonly item: number; readonly outcome: string }>;
}

function expectPurchase(expected: Expected, each: { item: number; key: number }): string {
  const earlier = expected.purchases.get(each.key);
  if (earlier !== undefined) return earlier === each.item ? "repeated" : "idempotency_conflict";
  if (items[each.item]?.isForSale !== true) return "item_not_for_sale";
  if (expected.owned.has(each.item)) return "already_owned";
  const price = priceOf(each.item);
  if (expected.stitches < price) return "insufficient_balance";
  expected.stitches -= price;
  expected.owned.set(each.item, "purchase");
  expected.purchases.set(each.key, each.item);
  return "bought";
}

function expectGrant(expected: Expected, each: { item: number; key: number }): string {
  const earlier = expected.grants.get(each.key);
  if (earlier !== undefined) return earlier.item === each.item ? earlier.outcome : "failed";
  const outcome = expected.owned.has(each.item) ? "compensated" : "granted";
  if (outcome === "granted") expected.owned.set(each.item, "level");
  else expected.stitches += 500;
  expected.grants.set(each.key, { item: each.item, outcome });
  return outcome;
}

const priceOf = (index: number): number => PRICES[RARITIES[index] ?? "common"];
const idOf = (index: number): string => items[index]?.id ?? "";

function describeAnswer({ purchase, isRepetition, code }: PurchaseAnswer): string {
  if (purchase === undefined) return code ?? "nothing";
  return isRepetition ? "repeated" : "bought";
}

/** Fails the sequence if an operation came out in none of the possible ways. */
function demand(result: string, possible: readonly string[]): void {
  if (possible.includes(result)) return;
  throw new Error(`The result was ${result} instead of ${possible.join(" or ")}`);
}

/** One player with their keys, who does one thing after the other. */
async function play(sequence: readonly Step[]): Promise<void> {
  const player = await platform.createPlayer();
  const keys = Array.from({ length: 6 }, () => randomUUID());
  const expected: Expected = {
    stitches: 0,
    owned: new Map(),
    purchases: new Map(),
    grants: new Map(),
  };
  const buy = async (each: { item: number; key: number }): Promise<string> => {
    const settings = { key: keys[each.key] ?? "", price: priceOf(each.item) };
    return describeAnswer(await platform.buy(player, idOf(each.item), settings));
  };
  const grant = (each: { item: number; key: number }): Promise<string> =>
    platform.grant(player, idOf(each.item), `level:${each.key}`).then(
      ({ outcome }) => outcome,
      () => "failed",
    );

  for (const each of sequence) {
    switch (each.name) {
      case "buy":
        demand(await buy(each), [expectPurchase(expected, each)]);
        break;
      case "grant":
        demand(await grant(each), [expectGrant(expected, each)]);
        break;
      case "earn":
        await platform.post(describeStitches(player, each.amount));
        expected.stitches += each.amount;
        break;
      case "publish":
        await offer(each.item, each.isForSale);
        break;
      case "buy and grant": {
        // Either of them can be the first, so one of two orders has to explain both results.
        const results = await Promise.all([buy(each), grant(each)]);
        const orders = [copy(expected), copy(expected)] as const;
        const bought = expectPurchase(orders[0], each);
        const purchaseFirst = [bought, expectGrant(orders[0], each)];
        const granted = expectGrant(orders[1], each);
        const grantFirst = [expectPurchase(orders[1], each), granted];
        demand(results.join(), [purchaseFirst.join(), grantFirst.join()]);
        const isPurchaseFirst = results.every((result, index) => result === purchaseFirst[index]);
        Object.assign(expected, isPurchaseFirst ? orders[0] : orders[1]);
        break;
      }
    }
  }
  await compare(player, expected);
}

const copy = ({ stitches, owned, purchases, grants }: Expected): Expected => ({
  stitches,
  owned: new Map(owned),
  purchases: new Map(purchases),
  grants: new Map(grants),
});

/** Withdraws an item or publishes it again, for all players. */
async function offer(index: number, isForSale: boolean): Promise<void> {
  const found = items[index];
  if (found === undefined || found.isForSale === isForSale) return;
  found.version += 1;
  found.isForSale = isForSale;
  const rarity = RARITIES[index] ?? "common";
  const document = isForSale ? describeItem({ rarity }) : null;
  expect(await platform.publish(found.id, found.version, document)).toMatchObject({
    status: "accepted",
  });
}

const byId = (one: { itemId: string }, other: { itemId: string }): number =>
  one.itemId.localeCompare(other.itemId);

/** Compares the collection with the ledger, and both with what the rules demand. */
async function compare(player: string, expected: Expected): Promise<void> {
  const owned = await platform.readOwned(player);
  expect(owned.toSorted(byId)).toEqual(
    [...expected.owned]
      .map(([index, source]) => ({
        itemId: idOf(index),
        source,
        price: source === "purchase" ? priceOf(index) : null,
      }))
      .toSorted(byId),
  );
  const ledger = await platform.readLedger(player);
  const sum = (kind: string): number =>
    ledger.filter((entry) => entry.kind === kind).reduce((total, { amount }) => total + amount, 0);
  const prices = owned.reduce((total, { price }) => total + (price ?? 0), 0);
  const compensated = [...expected.grants.values()].filter(
    ({ outcome }) => outcome === "compensated",
  ).length;
  expect(0 - sum("shop_purchase")).toBe(prices);
  expect(sum("item_compensation")).toBe(500 * compensated);
  expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: expected.stitches });
  expect(await findBreaches(platform.database, [player])).toEqual([]);
}

// [test:shop/sc-002#1]
it(
  `keeps balance and collection in agreement in ${SEQUENCES} random sequences`,
  { timeout: timeLimit(1_800_000) },
  async () => {
    const sequences = array(step, { minLength: 1, maxLength: 20, size: "max" });
    const checking = checkProperty(
      "balance and collection agree",
      // The items were published for this time.
      { arbitrary: sequences, cases: SEQUENCES, instant: platform.clock() },
      play,
    );
    await expect(checking).resolves.toBeUndefined();
  },
);
