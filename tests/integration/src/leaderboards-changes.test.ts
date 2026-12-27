import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, expect, it } from "vitest";

import {
  expectedPlaces,
  GAME,
  placesOf,
  startRankings,
  type TestRankings,
} from "./leaderboards-setup.ts";

let platform: TestRankings;
beforeEach(async () => {
  platform = await startRankings();
});
afterEach(() => platform[Symbol.asyncDispose]());

const readPlaces = async () => placesOf((await platform.readSeason()).entries);
const expectSoon = (read: () => Promise<string[]>, players: string[]) =>
  expect.poll(read, { timeout: 5000 }).toEqual(expectedPlaces(players));
const keep = async () => {
  await platform.untilDelivered();
  await platform.leaderboards.keepOnce();
};

// [test:leaderboards/fr-004#1]
it("New XP, a better score, a block and a deletion are visible after 5 seconds", async () => {
  const [a = "", b = "", c = "", d = ""] = await platform.addPlayers(4, 1000);
  await platform.addGame(GAME);
  platform.leaderboards.start();
  await expect.poll(() => platform.countLogs("season ranking rebuilt")).toBeGreaterThan(0);
  await expectSoon(readPlaces, [a, b, c, d]);

  await platform.award(d, 500);
  await expectSoon(readPlaces, [d, a, b, c]);
  const readScores = async () => placesOf((await platform.readGame()).entries);
  await platform.settle(a, { gameId: GAME, score: 100 });
  await platform.settle(b, { gameId: GAME, score: 200 });
  await expectSoon(readScores, [b, a]);
  await platform.settle(a, { gameId: GAME, score: 300 });
  await expectSoon(readScores, [a, b]);
  await platform.blockUntil(a, null);
  await expectSoon(readPlaces, [d, b, c]);
  await expectSoon(readScores, [b]);
  await platform.closeAccount(b);
  await expectSoon(readPlaces, [d, c]);
  await expectSoon(readScores, []);
});

// [test:leaderboards/fr-007#1]
it("The report about 300 XP arrives after the one about 400 XP", async () => {
  const [other = "", player = ""] = await platform.addPlayers(2, 351);
  await platform.setXp(player, 300, platform.clock());
  await keep();
  expect(await readPlaces()).toEqual(expectedPlaces([other, player]));
  const report = (seasonXp: number) =>
    platform.run((tx) =>
      platform.outbox.publish(tx, {
        name: "xp.awarded",
        version: 1,
        occurredAt: platform.clock(),
        accountId: player,
        payload: {
          seasonId: "2027-01",
          source: "session",
          sourceId: randomUUID(),
          xp: 100,
          seasonXp,
        },
      }),
    );
  // Without a report, the store does not know the change, so this reading comes from the store.
  await platform.setXp(player, 400, platform.clock());
  await platform.leaderboards.keepOnce();
  expect(await readPlaces()).toEqual(expectedPlaces([other, player]));

  for (const seasonXp of [400, 300, 300]) {
    await report(seasonXp);
    await keep();
    const { entries } = await platform.readSeason();
    expect(placesOf(entries)).toEqual(expectedPlaces([player, other]));
    expect(entries[0]?.xp).toBe(400);
  }
  expect(platform.countLogs("season ranking rebuilt")).toBe(1);
});

// [test:leaderboards/fr-011#1]
it("A blocked and a deleted player disappear, and the others move up", async () => {
  const players = await platform.addPlayers(105);
  const [first = "", second = "", third = "", fourth = "", ...others] = players;
  const reader = players[103] ?? "";
  await platform.addGame(GAME);
  for (const [index, player] of [first, second, third, fourth].entries()) {
    await platform.settle(player, { gameId: GAME, score: 100 - index });
  }
  await keep();
  await platform.blockUntil(third, null);
  await platform.closeAccount(first);
  const expectOthers = async () => {
    const { entries, own } = await platform.readSeason({ player: reader });
    expect(placesOf(entries)).toEqual(expectedPlaces([second, fourth, ...others.slice(0, 98)]));
    expect(own?.place).toBe(102);
    expect(placesOf(own?.neighbours ?? [])).toEqual(expectedPlaces(players.slice(101), 100));
  };
  // The stored ranking still has both, so the lasting data answer.
  await expectOthers();
  await keep();
  await expectOthers();
  const game = await platform.readGame({ player: fourth });
  expect(placesOf(game.entries)).toEqual(expectedPlaces([second, fourth]));
  expect(game.own).toEqual({ place: 2, score: 97 });
});

// [test:leaderboards/fr-011-expired#1]
it("A block of one hour ends without a report", async () => {
  const [a = "", b = "", c = ""] = await platform.addPlayers(3);
  await platform.addGame(GAME);
  for (const player of [a, b, c]) await platform.settle(player, { gameId: GAME, score: 100 });
  const end = new Date(platform.clock().getTime() + 3_600_000);
  await platform.blockUntil(b, end);
  await keep();
  platform.clock.moveTo(new Date(end.getTime() - 1));
  await platform.leaderboards.keepOnce();
  expect(await readPlaces()).toEqual(expectedPlaces([a, c]));
  expect((await platform.readGame()).entries).toHaveLength(2);
  platform.clock.moveTo(end);
  await platform.leaderboards.keepOnce();
  expect(await readPlaces()).toEqual(expectedPlaces([a, b, c]));
  expect((await platform.readGame()).entries).toHaveLength(3);
  expect(platform.countLogs("season ranking rebuilt")).toBe(1);
});
