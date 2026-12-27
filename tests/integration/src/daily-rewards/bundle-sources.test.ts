import { randomUUID } from "node:crypto";

import type { Bundle, RewardSource } from "@knit-arcade/api/daily-rewards";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describePayout } from "../wallet/fixture.ts";
import { LEVEL_ITEM, startRewards, type TestRewards } from "./setup.ts";

let platform: TestRewards;
beforeAll(async () => {
  platform = await startRewards();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** Everything that a bundle could have changed. */
const readAll = async (player: string) => ({
  balances: await platform.balances(player),
  boosters: await platform.readBoosters(player),
  grants: await platform.countGrants(player),
  items: await platform.database
    .selectFrom("platform.owned_item")
    .select("item_id")
    .where("account_id", "=", player)
    .execute(),
});

// [test:daily-rewards/fr-011#1]
describe("The source of a bundle", () => {
  it("may be a level for beads, stitches, boosters and items", async () => {
    const player = await platform.registerAt("2027-01-10T10:00:00.000Z");
    const bundle = { beads: 50, stitches: 20, boosters: ["xp"], items: [LEVEL_ITEM] } as const;
    const settings = { source: "level", sourceKey: "level:2027-01:5" } as const;
    const first = await platform.grant(player, bundle, settings);
    expect(first).toMatchObject({
      status: "granted",
      beads: 50,
      stitches: 20,
      items: [{ itemId: LEVEL_ITEM, outcome: "granted", stitches: 0 }],
    });
    expect(await platform.readRewards(player)).toEqual([
      ["level_reward", 50],
      ["reward_bundle", 20],
    ]);
    expect(await readAll(player)).toMatchObject({
      balances: { beads: 1050, stitches: 20 },
      items: [{ item_id: LEVEL_ITEM }],
    });
    expect(await platform.grant(player, bundle, settings)).toEqual({ ...first, repeated: true });

    // The shop decides about an item that is owned already.
    const next = { source: "level", sourceKey: "level:2027-02:5" } as const;
    expect(await platform.grant(player, { items: [LEVEL_ITEM] }, next)).toMatchObject({
      items: [{ itemId: LEVEL_ITEM, outcome: "compensated", stitches: 500 }],
    });
  });

  const refused: [string, RewardSource, Partial<Bundle>][] = [
    ...(["calendar", "quest", "achievement"] as const).flatMap(
      (source): [string, RewardSource, Partial<Bundle>][] => [
        [`a ${source} with beads`, source, { beads: 1, stitches: 5, boosters: ["xp"] }],
        [`a ${source} with an item`, source, { stitches: 5, items: [LEVEL_ITEM] }],
      ],
    ),
    ["an empty bundle", "level", {}],
    ["a negative amount", "level", { beads: -5, stitches: 5 }],
    ["a fraction", "quest", { stitches: 1.5 }],
  ];
  it.each(refused)("refuses %s as a whole", async (_name, source, bundle) => {
    const player = await platform.registerAt("2027-01-10T10:00:00.000Z");
    const before = await readAll(player);
    await expect(platform.grant(player, bundle, { source })).rejects.toThrow("not allowed");
    expect(await readAll(player)).toEqual(before);
    expect(platform.logs()).toContain("bundle refused");
  });
});

// [test:daily-rewards/fr-012-failure#1]
it("grants nothing if the last part fails, and undoes the cause as well", async () => {
  const player = await platform.registerAt("2027-01-10T10:00:00.000Z");
  const before = await readAll(player);
  const bundle = { beads: 50, stitches: 20, items: [LEVEL_ITEM, randomUUID()] };
  const granting = platform.run(async (tx) => {
    await platform.accounts.lockAccount(tx, player);
    await platform.wallet.post(tx, describePayout(player, 100));
    await platform.grantIn(tx, player, bundle, { source: "level" });
  });
  await expect(granting).rejects.toThrow("never accepted");
  expect(await readAll(player)).toEqual(before);
});

// [test:daily-rewards/fr-012-conflict#1]
it.each<[string, Partial<Bundle>]>([
  ["another amount", { stitches: 31, boosters: ["xp"] }],
  ["another booster", { stitches: 30, boosters: ["loyalty"] }],
  ["one booster more", { stitches: 30, boosters: ["xp", "xp"] }],
])("refuses a key that comes again with %s, and keeps the first grant", async (_name, other) => {
  const player = await platform.registerAt("2027-01-10T10:00:00.000Z");
  const settings = { sourceKey: "quest:1" };
  await platform.grant(player, { stitches: 30, boosters: ["xp"] }, settings);
  const before = await readAll(player);
  await expect(platform.grant(player, other, settings)).rejects.toThrow("another bundle");
  expect(await readAll(player)).toEqual(before);
});

// [test:daily-rewards/fr-012-blocked#1]
it("grants everything to a player who was blocked meanwhile, and the booster runs", async () => {
  const player = await platform.registerAt("2027-01-10T10:00:00.000Z");
  await platform.block(player);
  expect(await platform.grant(player, { stitches: 30, boosters: ["xp"] })).toMatchObject({
    status: "granted",
  });
  expect((await platform.balances(player)).stitches).toBe(30);
  expect(await platform.effective(player, "xp", "2027-01-10T20:00:00.000Z")).toBe(1500);
});
