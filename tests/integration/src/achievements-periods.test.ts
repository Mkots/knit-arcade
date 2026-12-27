import { removeOldProgress } from "@knit-arcade/api/achievements";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startAchievements, type TestAchievements } from "./achievements-fixtures.ts";

const SEASON = { kind: "season" } as const;
const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;

let platform: TestAchievements;
beforeAll(async () => {
  platform = await startAchievements();
});
beforeEach(async () => {
  await platform.clear();
  await platform.moveTo("2027-01-20T12:00:00.000Z");
});
afterAll(() => platform[Symbol.asyncDispose]());

/** The end of an entry of the list with its state, value and tiers. */
async function readShort(player: string): Promise<string[]> {
  const list = await platform.readList(player);
  return list.map(({ title, state, value, period, tiers }) => {
    const unlocked = tiers.filter(({ unlockedAt }) => unlockedAt !== null).length;
    const season = period.kind === "season" ? ` ${period.seasonId}` : "";
    return `${title}${season} ${state} ${value} ${unlocked}`;
  });
}

// [test:achievements/fr-005#1]
it("Session, level and tournament count for the period of their cause", async () => {
  await platform.add({ period: SEASON });
  await platform.add({
    title: { en: "Contender" },
    metric: "tournaments_entered",
    period: SEASON,
  });
  await platform.add({
    title: { en: "Climber" },
    metric: "level_reached",
    period: SEASON,
    thresholds: { bronze: 2, silver: 15, gold: 30 },
  });
  const player = await platform.createPlayer();
  await platform.moveTo("2027-02-01T00:10:00.000Z");
  await platform.settle(player, { chargedAt: "2027-01-31T23:59:59.999Z" });
  await platform.finalize([player], new Date("2027-02-01T00:00:00.000Z"));
  await platform.award(player, "session", {
    baseXp: 250,
    occurredAt: new Date("2027-01-31T23:59:59.999Z"),
  });
  await platform.untilDelivered();
  const values = await platform.readValues(player);
  expect(Object.keys(values).toSorted()).toEqual([
    "Climber 2027-01",
    "Contender 2027-01",
    "Night Owl 2027-01",
  ]);
  // The first instant of February is not in January any more.
  await platform.settle(player, { chargedAt: "2027-02-01T00:00:00.000Z" });
  await platform.untilDelivered();
  expect(await platform.readValues(player)).toEqual({ ...values, "Night Owl 2027-02": 1 });
});

// [test:achievements/fr-005-season#1]
it("A session charged on 31 January at 23:58 is settled on 1 February at 00:05", async () => {
  await platform.add({ period: SEASON });
  await platform.add({ title: { en: "Regular" }, metric: "active_days", period: SEASON });
  const player = await platform.createPlayer();
  await platform.moveTo("2027-02-01T00:05:00.000Z");
  await platform.settle(player, { chargedAt: "2027-01-31T23:58:00.000Z" });
  await platform.untilDelivered();
  expect(await platform.readTiers(player)).toEqual([
    "Night Owl 2027-01 bronze",
    "Regular 2027-01 bronze",
  ]);
  const ended = (await platform.readList(player)).find(({ state }) => state === "ended");
  expect(ended?.tiers[0]?.unlockedAt).toBe("2027-01-31T23:58:00.000Z");
  // The new season starts with nothing.
  expect(await readShort(player)).toEqual([
    "Night Owl 2027-02 open 0 0",
    "Regular 2027-02 open 0 0",
    "Night Owl 2027-01 ended 1 1",
    "Regular 2027-01 ended 1 1",
  ]);
});

// [test:achievements/fr-005-tournament#1]
it("A tournament ends on 1 February at 00:00, together with a window", async () => {
  await platform.add({
    title: { en: "Last Days" },
    metric: "tournaments_won",
    period: { kind: "window", startsOn: "2027-01-25", endsOn: "2027-02-01" },
  });
  await platform.add({ title: { en: "Contender" }, metric: "tournaments_entered", period: SEASON });
  const [winner, second] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.moveTo("2027-02-01T00:15:00.000Z");
  await platform.finalize([winner, second], new Date("2027-02-01T00:00:00.000Z"));
  await platform.untilDelivered();
  expect(await platform.readTiers(winner)).toEqual([
    "Contender 2027-01 bronze",
    "Last Days window bronze",
  ]);
  expect(await platform.readTiers(second)).toEqual(["Contender 2027-01 bronze"]);
});

// [test:achievements/fr-015#1]
it("A window without a tier ended 30 days and one second ago", async () => {
  const window = { kind: "window", startsOn: "2027-01-21", endsOn: "2027-01-28" } as const;
  await platform.add({ period: window, thresholds: { bronze: 2, silver: 3, gold: 4 } });
  await platform.add({ title: { en: "Regular" }, metric: "active_days", period: SEASON });
  const [player, idle] = [await platform.createPlayer(), await platform.createPlayer()];
  expect(await readShort(idle)).toEqual(["Night Owl open 0 0", "Regular 2027-01 open 0 0"]);

  await platform.moveTo("2027-01-25T12:00:00.000Z");
  await platform.settle(player);
  await platform.settle(player);
  await platform.settle(idle);
  await platform.untilDelivered();
  const end = Date.parse("2027-01-28T00:00:00.000Z");
  await platform.moveTo(new Date(end - 1).toISOString());
  expect((await readShort(idle))[0]).toBe("Night Owl open 1 0");
  await platform.moveTo(new Date(end).toISOString());
  expect((await readShort(idle)).at(-1)).toBe("Night Owl ended 1 0");

  await platform.moveTo(new Date(end + 30 * DAY).toISOString());
  expect((await readShort(idle)).at(-1)).toBe("Night Owl ended 1 0");
  await platform.moveTo(new Date(end + 30 * DAY + SECOND).toISOString());
  expect(await readShort(idle)).toEqual(["Regular 2027-02 open 0 0", "Regular 2027-01 ended 1 1"]);

  // What was unlocked stays without a limit, and a season without a tier is never shown.
  await platform.moveTo("2029-06-10T00:00:00.000Z");
  expect(await readShort(player)).toEqual([
    "Regular 2029-06 open 0 0",
    "Regular 2027-01 ended 1 1",
    "Night Owl ended 2 1",
  ]);
  expect(await readShort(await platform.createPlayer())).toEqual(["Regular 2029-06 open 0 0"]);
});

it("Values and marks leave 62 days after their period, and tiers never", async () => {
  await platform.add({ title: { en: "Regular" }, metric: "active_days", period: SEASON });
  await platform
    .add({
      title: { en: "Winter Week" },
      metric: "distinct_games",
      thresholds: { bronze: 1, silver: 2, gold: 3 },
      period: { kind: "window", startsOn: "2027-01-21", endsOn: "2027-01-28" },
    })
    .catch(() => {});
  await platform.add({ title: { en: "Night Owl" } });
  await platform.moveTo("2027-01-25T12:00:00.000Z");
  const player = await platform.createPlayer();
  await platform.settle(player);
  await platform.untilDelivered();
  const before = await platform.readValues(player);
  const tiers = await platform.readTiers(player);
  const { database, clock } = platform;
  const countMarks = async () => {
    const { rows } = await sql`select from platform.achievement_mark`.execute(database);
    return rows.length;
  };

  // The end of January is not yet 62 days ago.
  await platform.moveTo("2027-04-03T23:59:59.000Z");
  expect(await removeOldProgress({ database, clock })).toEqual({ removed: 0 });
  expect(await platform.readValues(player)).toEqual(before);

  // A cause of January that still waits needs the values.
  await platform.moveTo("2027-04-04T00:00:00.000Z");
  await platform.outbox.stop();
  await platform.settle(player, { chargedAt: "2027-01-26T12:00:00.000Z" });
  expect(await removeOldProgress({ database, clock })).toEqual({ removed: 0 });
  platform.outbox.start();
  await platform.untilDelivered();
  expect(await removeOldProgress({ database, clock })).toEqual({ removed: 3 });
  expect(await platform.readValues(player)).toEqual({ "Night Owl permanent": 2 });
  expect(await countMarks()).toBe(0);
  expect(await platform.readTiers(player)).toEqual(expect.arrayContaining(tiers));
  expect(await readShort(player)).toContain("Regular 2027-01 ended 2 2");
});
