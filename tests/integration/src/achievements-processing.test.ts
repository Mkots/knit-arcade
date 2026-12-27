import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { startAchievements, type TestAchievements } from "./achievements-fixtures.ts";
import { describeCharge } from "./game-sessions/charge.ts";
import { findBreaches } from "./properties/invariants.ts";

let platform: TestAchievements;
beforeAll(async () => {
  platform = await startAchievements();
});
beforeEach(() => platform.clear());
afterAll(() => platform[Symbol.asyncDispose]());

const PERFORMANCE = {
  title: { en: "Steady Hands" },
  metric: "best_performance",
  thresholds: { bronze: 500, silver: 750, gold: 950 },
} as const;

async function settleTimes(player: string, count: number): Promise<void> {
  for (let number = 0; number < count; number += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one session after the other, as a player has them
    await platform.settle(player);
  }
}

// [test:achievements/fr-003#1]
it("Refunded, open and demo sessions and cancelled tournaments change nothing", async () => {
  await platform.add();
  await platform.add({ title: { en: "Contender" }, metric: "tournaments_entered" });
  await platform.add({ title: { en: "Regular" }, metric: "active_days" });
  const player = await platform.createPlayer();
  await platform.settle(player);
  await platform.untilDelivered();
  const before = await platform.readValues(player);
  expect(before).toEqual({ "Night Owl permanent": 1, "Regular permanent": 1 });

  // A refund is reported, and an open session is only stored. A demo and a cancelled tournament leave neither.
  const now = platform.clock();
  const refunded = describeCharge(player, now);
  await platform.run((tx) =>
    platform.outbox.publish(tx, {
      name: "game_session.refunded",
      version: 1,
      occurredAt: now,
      accountId: player,
      payload: {
        gameSessionId: refunded.id,
        gameId: refunded.game_id,
        tournamentId: null,
        chargedAt: now.toISOString(),
        stake: 50,
        refundedAt: now.toISOString(),
        amount: 50,
        reason: "not_started",
      },
    }),
  );
  await platform.run((tx) => platform.openSession(tx, player));
  await platform.untilDelivered();
  expect(await platform.readValues(player)).toEqual(before);
});

// [test:achievements/fr-006#1]
it("A reached tier is unlocked and stays", async () => {
  await platform.add(PERFORMANCE);
  const player = await platform.createPlayer();
  await platform.settle(player, { performance: 499 });
  await platform.untilDelivered();
  expect(await platform.readTiers(player)).toEqual([]);
  await platform.settle(player, { performance: 500 });
  await platform.untilDelivered();
  expect(await platform.readTiers(player)).toEqual(["Steady Hands permanent bronze"]);
  await platform.settle(player, { performance: 3 });
  await platform.settle(player, { performance: 600 });
  await platform.untilDelivered();
  expect(await platform.readTiers(player)).toEqual(["Steady Hands permanent bronze"]);
  expect(await platform.readValues(player)).toEqual({ "Steady Hands permanent": 600 });
  expect(await platform.readRewards(player)).toEqual({ stitches: 100, boosters: [], xp: 100 });
});

// [test:achievements/fr-006-several#1]
it("One session with a performance of 800 for the thresholds 500, 750 and 950", async () => {
  await platform.add(PERFORMANCE);
  const player = await platform.createPlayer();
  await platform.settle(player, { performance: 800 });
  await platform.untilDelivered();
  expect(await platform.readTiers(player)).toEqual([
    "Steady Hands permanent bronze",
    "Steady Hands permanent silver",
  ]);
  expect(await platform.readRewards(player)).toMatchObject({ stitches: 400, xp: 350 });
});

// [test:achievements/fr-007#1]
it("Bronze, silver and gold pay their stitches, the booster and their XP", async () => {
  await platform.add();
  const player = await platform.createPlayer();
  const { beads } = await platform.balances(player);
  const rewards = [];
  for (let sessions = 1; sessions <= 3; sessions += 1) {
    await platform.settle(player);
    await platform.untilDelivered();
    rewards.push(await platform.readRewards(player));
  }
  expect(rewards).toEqual([
    { stitches: 100, boosters: [], xp: 100 },
    { stitches: 400, boosters: [], xp: 350 },
    { stitches: 1400, boosters: ["loyalty"], xp: 850 },
  ]);
  // Beads only come from the levels that the XP reached, and items from nothing.
  const { rewards: levels, items } = await platform.readPlayer(player);
  expect(levels).toEqual(["2027-01 2", "2027-01 3", "2027-01 4"]);
  expect((await platform.balances(player)).beads).toBe(beads + 150);
  expect(items).toEqual([]);
  const breaches = await findBreaches(platform.database, [player], {
    sessions: "stand-ins",
  });
  expect(breaches).toEqual([]);
});

// [test:achievements/fr-009#1]
it("Progress, tiers and rewards of a cause are stored together", async () => {
  await platform.add();
  await platform.add(PERFORMANCE);
  const player = await platform.createPlayer();
  // Everything is stored when the process stops, and nothing of it may be seen.
  platform.lose("end");
  await platform.settle(player, { performance: 800 });
  await expect.poll(() => platform.logs()).toContain("a delivery failed");
  expect(await platform.readValues(player)).toEqual({});
  expect(await platform.readTiers(player)).toEqual([]);
  expect(await platform.readRewards(player)).toEqual({ stitches: 0, boosters: [], xp: 0 });

  platform.lose("nothing");
  platform.clock.moveBy(60_000);
  await platform.untilDelivered();
  expect(await platform.readValues(player)).toEqual({
    "Night Owl permanent": 1,
    "Steady Hands permanent": 800,
  });
  expect(await platform.readTiers(player)).toHaveLength(3);
  expect(await platform.readRewards(player)).toMatchObject({ stitches: 500, xp: 450 });
});

describe("The same moment and the same cause", () => {
  // [test:achievements/fr-006-concurrent#1]
  it("Two settled sessions of a player with 8 of 10 are processed at the same moment", async () => {
    await platform.add({ thresholds: { bronze: 10, silver: 20, gold: 30 } });
    const player = await platform.createPlayer();
    await settleTimes(player, 8);
    await platform.untilDelivered();
    await Promise.all([platform.settle(player), platform.settle(player)]);
    await platform.untilDelivered();
    expect(await platform.readValues(player)).toEqual({ "Night Owl permanent": 10 });
    expect(await platform.readTiers(player)).toEqual(["Night Owl permanent bronze"]);
    expect(await platform.readRewards(player)).toMatchObject({ stitches: 100, xp: 100 });
  });

  // [test:achievements/fr-009-repeat#1]
  it("The settlement of session 10 of 10 is delivered twice", async () => {
    await platform.add({ thresholds: { bronze: 10, silver: 11, gold: 30 } });
    const player = await platform.createPlayer();
    await settleTimes(player, 9);
    await platform.untilDelivered();
    platform.lose("end");
    const logged = platform.logs().length;
    await platform.settle(player);
    await expect.poll(() => platform.logs().slice(logged)).toContain("a delivery failed");
    platform.lose("nothing");
    platform.clock.moveBy(60_000);
    await platform.untilDelivered();
    // Another look at the events, long after the pause between two attempts.
    platform.clock.moveBy(60_000);
    platform.outbox.wake();
    await platform.outbox.stop();
    platform.outbox.start();
    await platform.untilDelivered();
    expect(await platform.readValues(player)).toEqual({ "Night Owl permanent": 10 });
    expect(await platform.readTiers(player)).toEqual(["Night Owl permanent bronze"]);
    expect(await platform.readRewards(player)).toMatchObject({ stitches: 100, xp: 100 });
  });

  // [test:achievements/fr-009-rollback#1]
  it("The XP of a tier is refused after its stitches were granted", async () => {
    await platform.add();
    const player = await platform.createPlayer();
    platform.lose("xp");
    const logged = platform.logs().length;
    await platform.settle(player);
    await expect.poll(() => platform.logs().slice(logged)).toContain("a delivery failed");
    expect(await platform.readValues(player)).toEqual({});
    expect(await platform.readRewards(player)).toEqual({ stitches: 0, boosters: [], xp: 0 });
    platform.lose("nothing");
    platform.clock.moveBy(60_000);
    await platform.untilDelivered();
    expect(await platform.readTiers(player)).toEqual(["Night Owl permanent bronze"]);
    expect(await platform.readRewards(player)).toMatchObject({ stitches: 100, xp: 100 });
  });
});

// [test:achievements/fr-006-chain#1]
it("Gold of one achievement leads to level 5, the bronze threshold of another one", async () => {
  await platform.add({ ...PERFORMANCE, period: { kind: "season" } });
  await platform.add({
    title: { en: "Climber" },
    metric: "level_reached",
    period: { kind: "season" },
    thresholds: { bronze: 5, silver: 15, gold: 30 },
  });
  const player = await platform.createPlayer();
  // 850 XP of the three tiers lead from here to the 1,100 of level 5.
  await platform.award(player, "session", { sourceId: randomUUID(), baseXp: 250 });
  const session = await platform.settle(player, { performance: 1000 });
  await platform.untilDelivered();
  expect(await platform.readTiers(player)).toEqual([
    "Climber 2027-01 bronze",
    "Steady Hands 2027-01 bronze",
    "Steady Hands 2027-01 silver",
    "Steady Hands 2027-01 gold",
  ]);
  expect(await platform.readRewards(player)).toEqual({
    stitches: 1500,
    // The one for XP comes with level 5.
    boosters: ["loyalty", "xp"],
    xp: 1200,
  });
  // The news of the session name both.
  const news = await platform.readList(player, `?gameSessionId=${session.gameSessionId}`);
  expect(news.map(({ title }) => title)).toEqual(["Climber", "Steady Hands"]);
  expect(await platform.readList(player, `?gameSessionId=${randomUUID()}`)).toEqual([]);
});
