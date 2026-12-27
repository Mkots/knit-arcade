import { randomUUID } from "node:crypto";

import { XP_AMOUNTS } from "@knit-arcade/api/progression";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startProgression, type TestProgression } from "./progression-setup.ts";
import { finalize } from "./season-fixture.ts";

let platform: TestProgression;
beforeAll(async () => {
  platform = await startProgression();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readXp = async (player: string): Promise<number | undefined> =>
  (await platform.readPlayer(player)).seasons["2027-01"]?.xp;

// [test:progression/fr-003#1]
it("An easy and a hard quest give 50 XP each", async () => {
  const player = await platform.createPlayer();
  for (const sourceId of ["easy", "hard"]) {
    await platform.award(player, "quest", { sourceId, baseXp: XP_AMOUNTS.quest });
  }
  expect(await readXp(player)).toBe(100);
  await expect(platform.award(player, "quest", { baseXp: 100 })).rejects.toThrow("invalid_award");
});

// [test:progression/fr-004#1]
it("Bronze, silver and gold unlocked together give 850 XP", async () => {
  const player = await platform.createPlayer();
  await platform.run(async (tx) => {
    for (const [tier, baseXp] of Object.entries(XP_AMOUNTS.achievementTier)) {
      const sourceId = `night-owl:2027-01:${tier}`;
      await platform.awardIn(tx, player, "achievement_tier", { sourceId, baseXp });
    }
  });
  expect(await readXp(player)).toBe(850);
});

it.each([0, -5, 1.5, Number.NaN])("A session cannot be worth %d XP", async (baseXp) => {
  const player = await platform.createPlayer();
  await expect(platform.award(player, "session", { baseXp })).rejects.toThrow("invalid_award");
});

describe("The same cause", () => {
  // [test:progression/fr-006#1]
  it("The settlement of the same session arrives twice", async () => {
    const player = await platform.createPlayer();
    const cause = { sourceId: randomUUID(), baseXp: 1200, occurredAt: platform.clock() };
    const first = await platform.award(player, "session", cause);
    expect(first).toMatchObject({ xp: 1200, seasonXp: 1200, level: 5, repeated: false });
    await platform.award(player, "tournament_place");
    platform.clock.moveBy(60_000);
    const before = await platform.readPlayer(player);
    expect(await platform.award(player, "session", cause)).toEqual({ ...first, repeated: true });
    expect(await platform.readPlayer(player)).toEqual(before);
  });

  it("counts once for each source, and for each player", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    const sourceId = randomUUID();
    for (const [who, source] of [
      [player, "tournament_participation"],
      [player, "tournament_place"],
      [other, "tournament_participation"],
    ] as const) {
      expect(await platform.award(who, source, { sourceId })).toMatchObject({ repeated: false });
    }
    expect([await readXp(player), await readXp(other)]).toEqual([1100, 100]);
  });

  // [test:progression/fr-006-conflict#1]
  it("The same session is awarded with 50 XP and then with 60", async () => {
    const player = await platform.createPlayer();
    const cause = { sourceId: randomUUID(), baseXp: 50, occurredAt: platform.clock() };
    await platform.award(player, "session", cause);
    const later = new Date(cause.occurredAt.getTime() + 1);
    for (const change of [{ baseXp: 60 }, { occurredAt: later }]) {
      await expect(platform.award(player, "session", { ...cause, ...change })).rejects.toThrow(
        "award_conflict",
      );
    }
    expect(await readXp(player)).toBe(50);
  });
});

// [test:progression/fr-014#1]
it("XP for a season that is already final", async () => {
  await using arena = await startProgression();
  const player = await arena.createPlayer();
  await arena.award(player, "session", { baseXp: 150 });
  await arena.moveTo("2027-02-02T00:00:00.000Z");
  await arena.run((tx) => finalize(tx, "2027-01", []));
  const before = await arena.readPlayer(player);
  const operation = arena.run(async (tx) => {
    await arena.awardIn(tx, player, "quest");
    await arena.awardIn(tx, player, "session", {
      occurredAt: new Date("2027-01-31T23:59:59.999Z"),
    });
  });
  await expect(operation).rejects.toThrow("season_final");
  expect(await arena.readPlayer(player)).toEqual(before);
  expect(arena.reports).toHaveLength(1);
  const refused = arena
    .logs()
    .split("\n")
    .filter((line) => line.includes("xp refused"));
  expect(refused.map((line): unknown => JSON.parse(line))).toEqual([
    expect.objectContaining({ level: 50, source: "session", season: "2027-01" }),
  ]);
});

// [test:progression/fr-017#1]
it("One award with two new levels leads to one report of XP and two of levels, and its repetition to none", async () => {
  const player = await platform.createPlayer();
  const cause = { sourceId: randomUUID(), baseXp: 500, occurredAt: platform.clock() };
  platform.clock.moveBy(1000);
  await platform.award(player, "session", cause);
  const events = await platform.readEvents(player);
  const names = { seasonId: "2027-01", source: "session", sourceId: cause.sourceId };
  expect(events).toEqual(
    [
      { name: "xp.awarded", payload: { ...names, xp: 500, seasonXp: 500 } },
      { name: "level.reached", payload: { ...names, level: 2 } },
      { name: "level.reached", payload: { ...names, level: 3 } },
    ].map((event) => Object.assign(event, { occurredAt: cause.occurredAt })),
  );
  await platform.award(player, "session", cause);
  expect(await platform.readEvents(player)).toEqual(events);
  // Nothing is reported that was not stored.
  await expect(
    platform.run(async (tx) => {
      await platform.awardIn(tx, player, "quest");
      throw new Error("The cause fails");
    }),
  ).rejects.toThrow("The cause fails");
  expect(await platform.readEvents(player)).toEqual(events);
});
