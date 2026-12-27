import { settledSessions } from "@knit-arcade/api/game-sessions";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { dataOf, startProfiles, type TestProfiles } from "./player-profile-support.ts";

let platform: TestProfiles;
beforeAll(async () => {
  platform = await startProfiles();
  await platform.addGame("meteor-rush", { title: { en: "Meteor Rush" } });
  await platform.addGame("memory-grid", { title: { en: "Memory Grid" } });
  await platform.addGame("dungeon-run", { title: { en: "Dungeon Run" } });
});
afterAll(() => platform[Symbol.asyncDispose]());

const readGames = async (player: string) =>
  dataOf((await platform.readProfile(await platform.nicknameOf(player))).games);

// [test:player-profile/fr-008#1]
describe("The statistics of a player", () => {
  it("have three numbers for each played game, the most played one first", async () => {
    const player = await platform.createPlayer();
    await platform.settle(player, { gameId: "memory-grid", score: 40, performance: 800 });
    await platform.settle(player, { gameId: "meteor-rush", score: 1728, performance: 720 });
    await platform.settle(player, { gameId: "meteor-rush", score: 1800, performance: 700 });
    await platform.settle(player, { gameId: "dungeon-run", score: 7, performance: 70 });
    await platform.settle(await platform.createPlayer(), { gameId: "memory-grid", score: 99 });
    await platform.untilDelivered();
    expect(await readGames(player)).toEqual([
      {
        gameId: "meteor-rush",
        title: "Meteor Rush",
        offered: true,
        sessions: 2,
        bestScore: 1800,
        bestPerformance: 720,
      },
      {
        gameId: "dungeon-run",
        title: "Dungeon Run",
        offered: true,
        sessions: 1,
        bestScore: 7,
        bestPerformance: 70,
      },
      {
        gameId: "memory-grid",
        title: "Memory Grid",
        offered: true,
        sessions: 1,
        bestScore: 40,
        bestPerformance: 800,
      },
    ]);
  });

  it("leave out what was refunded, also after a rebuild", async () => {
    const player = await platform.createPlayer();
    await platform.run((tx) => platform.openSession(tx, player));
    await platform.endSession(player);
    await platform.rebuild(player);
    expect(await readGames(player)).toEqual([]);
  });
});

// [test:player-profile/fr-008-zero#1]
it("counts a session with score 0", async () => {
  const player = await platform.createPlayer();
  await platform.settle(player, { score: 0, performance: 0 });
  await platform.untilDelivered();
  expect(await readGames(player)).toMatchObject([
    { sessions: 1, bestScore: 0, bestPerformance: 0 },
  ]);
});

// [test:player-profile/fr-008-retired#1]
it.each(["retired", "hidden"] as const)(
  "keeps a %s game with its title and without a link",
  async (state) => {
    const game = await platform.addGame(`old-${state}`, { title: { en: `Old ${state}` } });
    const player = await platform.createPlayer();
    await platform.settle(player, { gameId: `old-${state}`, score: 12, performance: 3 });
    await platform.untilDelivered();
    await game.change({ state });
    expect(await readGames(player)).toEqual([
      { title: `Old ${state}`, offered: false, sessions: 1, bestScore: 12, bestPerformance: 3 },
    ]);
  },
);

// [test:player-profile/fr-009#1]
it("has a settled session at most 10 seconds later", async () => {
  const player = await platform.createPlayer();
  await platform.settle(player, { score: 5 });
  await expect
    .poll(() => readGames(player), { timeout: 10_000 })
    .toMatchObject([{ sessions: 1, bestScore: 5 }]);
});

// [test:player-profile/fr-009-twice#1]
it("counts a session once that is reported three times", async () => {
  const player = await platform.createPlayer();
  const session = await platform.settle(player);
  await platform.reportAgain(player, session);
  await platform.reportAgain(player, session);
  await platform.untilDelivered();
  expect(await readGames(player)).toMatchObject([{ sessions: 1 }]);
});

// [test:player-profile/fr-010#1]
describe("A rebuild", () => {
  it("gives the same statistics, and those of sessions that nobody reported", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    await platform.settle(player, { score: 10, performance: 100 });
    await platform.settle(player, { gameId: "memory-grid", score: 20, performance: 50 });
    await platform.settle(other, { score: 30, performance: 300 });
    await platform.untilDelivered();
    const before = [await readGames(player), await readGames(other)];
    await platform.rebuild();
    expect([await readGames(player), await readGames(other)]).toEqual(before);

    // More than one page of them, many at the same instant.
    await platform.storeSessions(
      Array.from({ length: 1001 }, (_, index) =>
        Object.assign(platform.describeResult({ score: index, performance: 1 }), {
          accountId: player,
        }),
      ),
    );
    expect(await platform.rebuild(player)).toEqual({ accounts: 1, sessions: 1003 });
    expect(await readGames(player)).toMatchObject([
      { gameId: "meteor-rush", sessions: 1002, bestScore: 1000, bestPerformance: 100 },
      { gameId: "memory-grid", sessions: 1 },
    ]);
    expect(await readGames(other)).toEqual(before[1]);
  });

  it("corrects numbers that are wrong", async () => {
    const player = await platform.createPlayer();
    await platform.settle(player, { score: 10, performance: 100 });
    await platform.untilDelivered();
    await platform.database
      .updateTable("platform.player_game_statistics")
      .set({ sessions: 9, best_score: 9999 })
      .where("account_id", "=", player)
      .execute();
    await platform.rebuild(player);
    expect(await readGames(player)).toMatchObject([{ sessions: 1, bestScore: 10 }]);
  });
});

// [test:player-profile/fr-010-concurrent#1]
describe("A session that is settled during a rebuild counts once", () => {
  it.each(["before", "after"] as const)(
    "if it is stored %s the sessions are read",
    async (order) => {
      const player = await platform.createPlayer();
      await platform.settle(player, { score: 10 });
      await platform.untilDelivered();
      const isHeld = Promise.withResolvers<void>();
      const goOn = Promise.withResolvers<void>();
      const rebuilding = platform.rebuild(player, async (tx, search) => {
        if (order === "before") {
          isHeld.resolve();
          await goOn.promise;
        }
        const sessions = await settledSessions(tx, search);
        if (order === "after") {
          isHeld.resolve();
          await goOn.promise;
        }
        return sessions;
      });
      await isHeld.promise;
      await platform.settle(player, { score: 20 });
      // The report waits, and visitors still see the profile.
      await platform.untilWaiting(1);
      expect(await readGames(player)).toMatchObject([{ sessions: 1, bestScore: 10 }]);
      goOn.resolve();
      await rebuilding;
      await platform.untilDelivered();
      expect(await readGames(player)).toMatchObject([{ sessions: 2, bestScore: 20 }]);
    },
  );
});
