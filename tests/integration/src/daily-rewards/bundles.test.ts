import { afterAll, beforeAll, expect, it } from "vitest";

import { startRewards, type TestRewards } from "./setup.ts";

let platform: TestRewards;
beforeAll(async () => {
  platform = await startRewards();
});
afterAll(() => platform[Symbol.asyncDispose]());

// [test:daily-rewards/fr-012#1]
it("grants a bundle once, however often it is repeated", async () => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  const bundle = { stitches: 30, boosters: ["xp", "loyalty", "xp"] } as const;
  const settings = { sourceKey: "quest:2027-01-05:1" };
  const first = await platform.grant(player, bundle, settings);
  const boosters = [
    ["xp", "2027-01-05T12:00:00.000Z", "2027-01-06T12:00:00.000Z"],
    ["loyalty", "2027-01-05T12:00:00.000Z", "2027-01-06T12:00:00.000Z"],
    ["xp", "2027-01-06T12:00:00.000Z", "2027-01-07T12:00:00.000Z"],
  ].map(([kind, start = "", end = ""]) => ({
    kind,
    startsAt: new Date(start),
    endsAt: new Date(end),
  }));
  expect(first).toMatchObject({
    status: "granted",
    repeated: false,
    beads: 0,
    stitches: 30,
    boosters,
    items: [],
  });
  platform.moveTo("2027-01-09T00:00:00.000Z");
  expect(await platform.grant(player, bundle, settings)).toEqual({ ...first, repeated: true });
  expect(await platform.readRewards(player)).toEqual([["reward_bundle", 30]]);
  expect(await platform.readBoosters(player)).toHaveLength(3);

  // The key belongs to this account and this source.
  const other = await platform.createPlayer();
  expect(await platform.grant(other, bundle, settings)).toMatchObject({ repeated: false });
  expect(
    await platform.grant(player, bundle, { ...settings, source: "achievement" }),
  ).toMatchObject({ repeated: false });
});

it("grants a bundle once to several callers at the same time", async () => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  const letGo = await platform.holdWallet(player);
  const granting = [1, 2, 3].map(() =>
    platform.grant(player, { stitches: 30, boosters: ["xp"] }, { sourceKey: "same" }),
  );
  await platform.untilWaiting(3);
  await letGo();
  const results = await Promise.all(granting);
  expect(results.filter((result) => "repeated" in result && !result.repeated)).toHaveLength(1);
  expect(await platform.readRewards(player)).toEqual([["reward_bundle", 30]]);
  expect(await platform.readBoosters(player)).toHaveLength(1);
});

// [test:daily-rewards/fr-012-booster-only#1]
it("grants a bundle with only a booster without an entry in the ledger", async () => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  const before = await platform.readLedger(player);
  await platform.grant(player, { boosters: ["loyalty"] });
  expect(await platform.readBoosters(player)).toHaveLength(1);
  expect(await platform.readLedger(player)).toEqual(before);
});
