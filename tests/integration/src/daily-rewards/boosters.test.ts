import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startRewards, type TestRewards } from "./setup.ts";

let platform: TestRewards;
beforeAll(async () => {
  platform = await startRewards();
});
afterAll(() => platform[Symbol.asyncDispose]());

// [test:daily-rewards/fr-013#1]
it("makes a booster of each kind last 24 hours with 1500 permille", async () => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  await platform.grant(player, { boosters: ["xp", "loyalty"] });
  expect(await platform.readBoosters(player)).toEqual([
    "loyalty 2027-01-05T12:00:00.000Z 2027-01-06T12:00:00.000Z",
    "xp 2027-01-05T12:00:00.000Z 2027-01-06T12:00:00.000Z",
  ]);
  for (const kind of ["xp", "loyalty"] as const) {
    expect(await platform.effective(player, kind, "2027-01-05T20:00:00.000Z")).toBe(1500);
  }
  const { permille } = await platform.readActive(player);
  expect(permille).toBe(1500);
});

// [test:daily-rewards/fr-014#1]
describe("A booster starts", () => {
  it("at once, or after the last one of its kind", async () => {
    const player = await platform.registerAt("2027-01-05T18:00:00.000Z");
    await platform.grant(player, { boosters: ["xp"] });
    platform.moveTo("2027-01-06T10:00:00.000Z");
    await platform.grant(player, { boosters: ["xp", "loyalty", "xp"] });
    // Later than all of them.
    platform.moveTo("2027-01-20T00:00:00.000Z");
    await platform.grant(player, { boosters: ["xp"] });
    expect(await platform.readBoosters(player)).toEqual([
      "xp 2027-01-05T18:00:00.000Z 2027-01-06T18:00:00.000Z",
      "loyalty 2027-01-06T10:00:00.000Z 2027-01-07T10:00:00.000Z",
      "xp 2027-01-06T18:00:00.000Z 2027-01-07T18:00:00.000Z",
      "xp 2027-01-07T18:00:00.000Z 2027-01-08T18:00:00.000Z",
      "xp 2027-01-20T00:00:00.000Z 2027-01-21T00:00:00.000Z",
    ]);
  });

  it("before the end of a season and goes on after it", async () => {
    const player = await platform.registerAt("2027-01-31T20:00:00.000Z");
    await platform.grant(player, { boosters: ["loyalty"] });
    platform.moveTo("2027-02-01T10:00:00.000Z");
    await platform.grant(player, { boosters: ["loyalty"] });
    expect(await platform.readBoosters(player)).toEqual([
      "loyalty 2027-01-31T20:00:00.000Z 2027-02-01T20:00:00.000Z",
      "loyalty 2027-02-01T20:00:00.000Z 2027-02-02T20:00:00.000Z",
    ]);
    expect(await platform.effective(player, "loyalty", "2027-02-01T00:00:00.000Z")).toBe(1500);
  });
});

// [test:daily-rewards/fr-014-end#1]
it("starts a booster at the exact end of the active one without a gap", async () => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  await platform.grant(player, { boosters: ["xp"] });
  platform.moveTo("2027-01-06T12:00:00.000Z");
  await platform.grant(player, { boosters: ["xp"] });
  expect(await platform.readBoosters(player)).toEqual([
    "xp 2027-01-05T12:00:00.000Z 2027-01-06T12:00:00.000Z",
    "xp 2027-01-06T12:00:00.000Z 2027-01-07T12:00:00.000Z",
  ]);
});

// [test:daily-rewards/fr-014-parallel#1]
it("lets two boosters that are granted at the same time follow each other", async () => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  const letGo = await platform.holdWallet(player);
  const granting = [1, 2].map(() => platform.grant(player, { boosters: ["xp"] }));
  await platform.untilWaiting(2);
  await letGo();
  await Promise.all(granting);
  expect(await platform.readBoosters(player)).toEqual([
    "xp 2027-01-05T12:00:00.000Z 2027-01-06T12:00:00.000Z",
    "xp 2027-01-06T12:00:00.000Z 2027-01-07T12:00:00.000Z",
  ]);
});
