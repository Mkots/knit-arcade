import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  expectedPlaces,
  placesOf,
  startRankings,
  type TestRankings,
} from "./leaderboards-setup.ts";

const REBUILT = "season ranking rebuilt";

let platform: TestRankings;
beforeEach(async () => {
  platform = await startRankings();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await platform[Symbol.asyncDispose]();
});

const keep = () => platform.leaderboards.keepOnce();

/** Compares the whole answer for a player behind the first 100. */
async function expectOrder(players: readonly string[], reader = players.length - 3) {
  const { entries, own } = await platform.readSeason({ player: players[reader] ?? "" });
  expect(placesOf(entries)).toEqual(expectedPlaces(players.slice(0, 100)));
  expect(own?.place).toBe(reader + 1);
  expect(placesOf(own?.neighbours ?? [])).toEqual(
    expectedPlaces(players.slice(reader - 2, reader + 3), reader - 1),
  );
}

// [test:leaderboards/fr-008#1]
it("All stored rankings are lost while XP is awarded", async () => {
  const players = await platform.addPlayers(120);
  await keep();
  await platform.lose();
  const [last = ""] = players.slice(-1);
  // After the reading and the start of the rebuild, right before the XP that it read are written.
  platform.interrupt(3, async () => {
    await platform.award(last, 200_000);
    await platform.untilDelivered();
  });
  await expectOrder(players);
  await keep();
  await expectOrder([last, ...players.slice(0, -1)]);
  expect(platform.countLogs(REBUILT)).toBe(2);
  expect(platform.countLogs("season ranking incomplete")).toBe(1);
  // Nothing is left of the one before.
  expect(await platform.storedKeys()).toHaveLength(3);
});

// [test:leaderboards/fr-008-partial#1]
describe("A part is lost", () => {
  it.each(["order", "members", "meta"])(
    "Only the sorted entries of a season are lost, or another key: %s",
    async (part) => {
      const players = await platform.addPlayers(120);
      await keep();
      expect(await platform.lose(`*:${part}`)).toBe(1);
      await expectOrder(players);
      expect(platform.countLogs("season ranking incomplete")).toBe(1);
      await keep();
      await expectOrder(players);
      expect(platform.countLogs(REBUILT)).toBe(2);
    },
  );

  it("The rankings are lost between two pages of a rebuild", async () => {
    const players = await platform.addPlayers(1500);
    // The start, then two parts of up to 1000 players.
    platform.interrupt(3, () => platform.lose());
    await keep();
    expect(platform.countLogs(REBUILT)).toBe(0);
    expect(platform.countLogs("season ranking incomplete")).toBe(1);
    await expectOrder(players);
    await keep();
    expect(platform.countLogs(REBUILT)).toBe(1);
    await expectOrder(players);
  });
});

// [test:leaderboards/fr-009#1]
it("The store cannot be reached for 60 seconds", { timeout: 120_000 }, async () => {
  const players = await platform.addPlayers(120);
  await keep();
  platform.proxy.silence();
  const [last = ""] = players.slice(-1);
  await platform.award(last, 200_000);
  await platform.untilDelivered();
  const order = [last, ...players.slice(0, -1)];
  await keep();
  await expectOrder(order);
  platform.clock.moveBy(60_000);
  await keep();
  await expectOrder(order);
  expect(platform.countLogs("season rankings cannot be kept")).toBe(1);

  platform.proxy.restore();
  await expect
    .poll(
      async () => {
        await keep();
        return platform.countLogs("season rankings are kept again");
      },
      { timeout: 30_000 },
    )
    .toBe(1);
  await expectOrder(order);
  expect(platform.countLogs(REBUILT)).toBe(2);
});

// [test:leaderboards/fr-009-award#1]
it("All rankings are lost and an award is applied before the next reading", async () => {
  const players = await platform.addPlayers(120);
  await keep();
  await platform.lose();
  const [last = ""] = players.slice(-1);
  await platform.award(last, 200_000);
  await platform.untilDelivered();
  const order = [last, ...players.slice(0, -1)];
  // The award is applied with the first script. The second one starts the rebuild.
  let isRead = false;
  platform.interrupt(2, async () => {
    expect(platform.countLogs("season ranking incomplete")).toBe(1);
    expect(await platform.storedKeys()).toEqual([]);
    await expectOrder(order);
    isRead = true;
  });
  await keep();
  expect(isRead).toBe(true);
  await expectOrder(order);
});

it("A ranking is built again after an hour, whatever it has", async () => {
  const [a = "", b = ""] = await platform.addPlayers(2);
  await keep();
  // Nobody reports this change, which never happens in the platform.
  await platform.setXp(b, 200_000, platform.clock());
  await keep();
  expect(placesOf((await platform.readSeason()).entries)).toEqual(expectedPlaces([a, b]));
  const now = performance.now();
  vi.spyOn(performance, "now").mockReturnValue(now + 3_600_001);
  await keep();
  expect(placesOf((await platform.readSeason()).entries)).toEqual(expectedPlaces([b, a]));
  expect(platform.countLogs("season ranking incomplete")).toBe(0);
});

// [test:leaderboards/sc-001#1]
it("A ranking of 10 000 players is rebuilt within 30 seconds, without a wrong place meanwhile", async () => {
  const players = await platform.addPlayers(10_000);
  platform.leaderboards.start();
  await expect.poll(() => platform.countLogs(REBUILT), { timeout: 30_000 }).toBe(1);
  await expectOrder(players);
  await platform.lose();
  const lostAt = performance.now();
  let readings = 0;
  while (platform.countLogs(REBUILT) < 2) {
    await expectOrder(players);
    readings += 1;
    expect(performance.now() - lostAt).toBeLessThan(30_000);
  }
  expect(readings).toBeGreaterThan(0);
  await expectOrder(players);
});
