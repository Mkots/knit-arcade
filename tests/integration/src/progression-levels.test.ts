import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { defaultItem, startProgression, type TestProgression } from "./progression-setup.ts";
import { findBreaches } from "./properties/invariants.ts";

let platform: TestProgression;
beforeAll(async () => {
  platform = await startProgression();
});
afterAll(() => platform[Symbol.asyncDispose]());

const findProblems = (player: string) => findBreaches(platform.database, [player]);

// [test:progression/fr-009#1]
it("Level 2 grants 50 beads without a claim", async () => {
  const player = await platform.createPlayer();
  await platform.award(player, "session", { baseXp: 199 });
  expect(await platform.readPlayer(player)).toMatchObject({
    seasons: { "2027-01": { level: 1 } },
    balances: { beads: 1000 },
  });
  await platform.award(player, "session", { baseXp: 1 });
  expect(await platform.readPlayer(player)).toEqual({
    seasons: { "2027-01": { xp: 200, level: 2 } },
    rewards: ["2027-01 2"],
    items: [],
    boosters: [],
    balances: { beads: 1050, stitches: 0 },
  });
  expect(await platform.readLedger(player)).toContainEqual(
    expect.objectContaining({ kind: "level_reward", amount: 50, balance: 1050 }),
  );
});

// [test:progression/fr-010#1]
it("Level 10 grants its item, also if it was withdrawn from sale, and an XP booster", async () => {
  await using arena = await startProgression();
  expect(await arena.publish("item", defaultItem(10), 2, null)).toEqual(["accepted"]);
  const player = await arena.createPlayer();
  // Level 9 begins at 3000 XP.
  await arena.award(player, "session", { baseXp: 3000 });
  expect(await arena.readPlayer(player)).toMatchObject({
    items: [defaultItem(5)],
    boosters: ["xp"],
  });
  const reached = await arena.award(player, "session", { baseXp: 600 });
  expect(reached.levels).toEqual([{ level: 10, itemId: defaultItem(10), isCompensated: false }]);
  expect(await arena.readPlayer(player)).toMatchObject({
    items: [defaultItem(5), defaultItem(10)],
    boosters: ["xp", "xp"],
    balances: { beads: 1450 },
  });
});

describe("The reward of a level", () => {
  // [test:progression/fr-011#1]
  it("Level 5 is reached in two seasons and rewarded in both", async () => {
    await using arena = await startProgression();
    const player = await arena.createPlayer();
    await arena.award(player, "session", { baseXp: 1100 });
    await arena.moveTo("2027-02-03T10:00:00.000Z");
    await arena.award(player, "session", { baseXp: 1100 });
    const expected = {
      items: [defaultItem(5)],
      boosters: ["xp", "xp"],
      // The item is owned by now, so its compensation comes instead.
      balances: { beads: 1400, stitches: 500 },
    };
    expect(await arena.readPlayer(player)).toMatchObject({
      ...expected,
      rewards: [
        "2027-01 2",
        "2027-01 3",
        "2027-01 4",
        "2027-01 5",
        "2027-02 2",
        "2027-02 3",
        "2027-02 4",
        "2027-02 5 compensated",
      ],
    });
    await arena.award(player, "session", { baseXp: 10 });
    expect(await arena.readPlayer(player)).toMatchObject(expected);
  });

  // [test:progression/fr-011-several#1]
  it("1100 XP in one award at level 1", async () => {
    const player = await platform.createPlayer();
    const { levels } = await platform.award(player, "session", { baseXp: 1100 });
    expect(levels.map(({ level }) => level)).toEqual([2, 3, 4, 5]);
    expect(await platform.readPlayer(player)).toEqual({
      seasons: { "2027-01": { xp: 1100, level: 5 } },
      rewards: ["2027-01 2", "2027-01 3", "2027-01 4", "2027-01 5"],
      items: [defaultItem(5)],
      boosters: ["xp"],
      balances: { beads: 1200, stitches: 0 },
    });
    expect(await findProblems(player)).toEqual([]);
  });

  it("ends with level 60", async () => {
    const player = await platform.createPlayer();
    await platform.award(player, "session", { baseXp: 97_350 });
    const before = await platform.readPlayer(player);
    expect(before).toMatchObject({ balances: { beads: 1000 + 59 * 50 } });
    expect(before.items).toHaveLength(12);
    await platform.award(player, "tournament_place");
    expect(await platform.readPlayer(player)).toEqual({
      ...before,
      seasons: { "2027-01": { xp: 98_350, level: 60 } },
    });
  });
});

// [test:progression/fr-012#1]
it("Two awards of 150 XP at the same moment", async () => {
  const player = await platform.createPlayer();
  // Both are under way before one of them can go on.
  const release = await platform.holdWallet(player);
  const pool = platform.connect();
  const awards = Promise.all(
    [1, 2].map(() =>
      platform.run((tx) => platform.awardIn(tx, player, "session", { baseXp: 150 }), pool),
    ),
  );
  await platform.untilWaiting(2);
  await release();
  const results = await awards;
  expect(results.map(({ seasonXp }) => seasonXp).toSorted((one, other) => one - other)).toEqual([
    150, 300,
  ]);
  expect(await platform.readPlayer(player)).toMatchObject({
    seasons: { "2027-01": { xp: 300, level: 2 } },
    rewards: ["2027-01 2"],
    balances: { beads: 1050 },
  });
});

// [test:progression/fr-013#1]
it("The item cannot be granted after the beads were posted", async () => {
  const player = await platform.createPlayer();
  await platform.award(player, "session", { baseXp: 1000 });
  const before = await platform.readPlayer(player);
  const cause = { sourceId: randomUUID(), baseXp: 100, occurredAt: platform.clock() };
  platform.failBundles(true);
  await expect(platform.award(player, "session", cause)).rejects.toThrow("The bundle fails");
  platform.failBundles(false);
  expect(await platform.readPlayer(player)).toEqual(before);
  await platform.award(player, "session", cause);
  await platform.award(player, "session", cause);
  expect(await platform.readPlayer(player)).toMatchObject({
    seasons: { "2027-01": { xp: 1100, level: 5 } },
    items: [defaultItem(5)],
    boosters: ["xp"],
    balances: { beads: 1200 },
  });
  expect(await findProblems(player)).toEqual([]);
});

// [test:progression/sc-001#1]
it("A reference month ends at level 19 with 900 beads, 3 items and 3 boosters", async () => {
  await using arena = await startProgression();
  await arena.moveTo("2027-01-01T12:00:00.000Z");
  const player = await arena.createPlayer();
  for (let day = 1; day <= 30; day += 1) {
    const date = `2027-01-${String(day).padStart(2, "0")}`;
    await arena.moveTo(`${date}T12:00:00.000Z`);
    // The model has 200 XP from sessions on each day, whatever boosters add to them.
    const { boosterPermille } = await arena.award(player, "active_day", { sourceId: date });
    expect(boosterPermille).toBe(1000);
    const chargedAt = new Date("2027-01-01T00:00:00.000Z");
    await arena.award(player, "session", { baseXp: 200, occurredAt: chargedAt });
    for (const quest of ["easy", "medium", "hard"]) {
      await arena.award(player, "quest", { sourceId: `${date}:${quest}` });
    }
  }
  const { seasons, items, boosters, balances } = await arena.readPlayer(player);
  expect(seasons).toEqual({ "2027-01": { xp: 12_000, level: 19 } });
  expect(balances).toEqual({ beads: 1900, stitches: 0 });
  expect(items).toEqual([5, 10, 15].map(defaultItem));
  expect(boosters).toEqual(["xp", "xp", "xp"]);
});
