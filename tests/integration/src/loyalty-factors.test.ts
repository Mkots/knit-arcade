import { randomUUID } from "node:crypto";

import { applyShippedDefinitions, publishDefinition } from "@knit-arcade/api/administration";
import { createExchange } from "@knit-arcade/api/exchange";
import { createItemKind, createShop, ITEM_PRICES } from "@knit-arcade/api/shop";
import { exchangeSchema, purchaseSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";
import { describeItem } from "./shop-support.ts";
import { describeStitches, type Neighbours } from "./wallet/fixture.ts";

function createRoutes({ accounts, wallet, ...common }: Neighbours) {
  const options = {
    ...common,
    mediaUrl: "https://assets.example/media",
    webOrigin: "https://knit-arcade.example",
    requireActiveAccount: (tx: Transaction, accountId: string) =>
      accounts.requireActiveAccount(tx, accountId),
    requirePartOpen: () => Promise.resolve(),
    lockWallets: wallet.lockWallets,
    balances: wallet.balances,
    post: wallet.post,
    prices: ITEM_PRICES,
  };
  return createExchange(options).routes.route("/", createShop(options).routes);
}

const ITEM = randomUUID();

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty({ addRoutes: createRoutes });
  const { database, clock, logger } = platform;
  const kind = createItemKind({ clock, logger });
  await applyShippedDefinitions({ database, clock, logger }, [kind]);
  const version = { kind, id: ITEM, version: 1, document: describeItem(), actor: null };
  await publishDefinition({ database, clock }, version);
});
afterAll(() => platform[Symbol.asyncDispose]());

/** Everything besides the spend of a session, once for this player. The amounts are those of the rules without any factor. */
async function receiveEverything(player: string) {
  await platform.post(describeStitches(player, 5000));
  const before = await platform.balances(player);
  const bundles = [];
  for (const source of ["quest", "achievement", "calendar"] as const) {
    const { stitches } = await platform.balances(player);
    await platform.run((tx) =>
      platform.rewards.grantBundle(tx, {
        accountId: player,
        source,
        sourceKey: randomUUID(),
        bundle: { beads: 0, stitches: 100, boosters: [], items: [] },
        occurredAt: platform.clock(),
      }),
    );
    bundles.push((await platform.balances(player)).stitches - stitches);
  }

  const exchange = await platform.request("POST", "/v1/exchange", {
    player,
    key: randomUUID(),
    body: { stitches: 300, beads: 15 },
  });
  const purchase = await platform.request("POST", `/v1/shop/${ITEM}/purchase`, {
    player,
    key: randomUUID(),
    body: { price: 1500 },
  });
  const after = await platform.balances(player);
  return {
    bundles,
    beads: exchangeSchema.parse(exchange.body).beads,
    price: purchaseSchema.parse(purchase.body).price,
    change: { beads: after.beads - before.beads, stitches: after.stitches - before.stitches },
  };
}

// [test:loyalty/fr-010#1]
it("applies the booster to the spend alone, and no factor to anything of other features", async () => {
  const [boosted, plain] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.moveTo("2027-02-10T12:00:00.000Z");
  await platform.run((tx) =>
    platform.finalizeIn(tx, "2027-01", [{ accountId: boosted, level: 60 }]),
  );
  await platform.giveBooster(boosted);
  platform.clock.moveBy(1000);
  for (const player of [boosted, plain]) {
    await platform.settle(player, { spend: 100 });
    await platform.finalizeTournament({ [player]: 100 });
    await expect.poll(() => platform.readGrants(player)).toHaveLength(3);
  }
  expect(await platform.readGrants(boosted)).toMatchObject([
    { cause: "session", multiplier: 1500, booster: 1500, amount: 225 },
    { cause: "active_day", multiplier: 1500, booster: 1000, amount: 75 },
    { cause: "tournament_entry", multiplier: 1500, booster: 1000, amount: 150 },
  ]);

  const expected = {
    bundles: [100, 100, 100],
    beads: 15,
    price: 1500,
    change: { beads: 15, stitches: 300 - 300 - 1500 },
  };
  expect(await receiveEverything(boosted)).toEqual(expected);
  expect(await receiveEverything(plain)).toEqual(expected);
});
