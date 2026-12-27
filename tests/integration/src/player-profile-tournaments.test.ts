import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { dataOf, startProfiles, type TestProfiles } from "./player-profile-support.ts";

const HOUR = 60 * 60 * 1000;

let platform: TestProfiles;
beforeAll(async () => {
  platform = await startProfiles();
  await platform.addGame("meteor-rush", { title: { en: "Meteor Rush" } });
  await platform.addGame("memory-grid", { title: { en: "Memory Grid" } });
});
afterAll(() => platform[Symbol.asyncDispose]());

const readPage = async (player: string, page?: number) => {
  const query = page === undefined ? "" : `?tournamentPage=${page}`;
  return dataOf((await platform.readProfile(await platform.nicknameOf(player), query)).tournaments);
};

/** Ends as many tournaments with this player, one after the other. They are called by their number. */
async function finish(player: string, count: number): Promise<void> {
  const start = platform.clock().getTime();
  // Their events do not have to arrive in this order.
  for (let number = count; number > 0; number -= 1) {
    await platform.finalize([player], {
      name: { en: `Cup ${number}` },
      endedAt: new Date(start + number * HOUR).toISOString(),
    });
  }
  await platform.untilDelivered();
}

// [test:player-profile/fr-011#1]
describe("The history of tournaments", () => {
  it("has the place of each of four participants, and nothing about prizes", async () => {
    const players = [
      await platform.createPlayer(),
      await platform.createPlayer(),
      await platform.createPlayer(),
      await platform.createPlayer(),
    ];
    const tournament = await platform.finalize(players, {
      games: ["meteor-rush", "memory-grid"],
      endedAt: "2027-01-03T12:00:00.000Z",
    });
    for (const [index, player] of players.entries()) {
      // At most 10 seconds after the end.
      await expect
        .poll(() => readPage(player), { timeout: 10_000 })
        .toEqual({
          page: 1,
          pages: 1,
          entries: [
            {
              name: "Winter Weekend",
              games: ["Meteor Rush", "Memory Grid"],
              place: index + 1,
              participants: 4,
              endedOn: "2027-01-03",
            },
          ],
        });
    }
    // The same result again changes nothing.
    await platform.finalize(players, tournament);
    await platform.untilDelivered();
    expect((await readPage(players[0] ?? "")).entries).toHaveLength(1);
  });

  it("has pages of 10, the newest first", async () => {
    const player = await platform.createPlayer();
    await finish(player, 23);
    const pages = [await readPage(player), await readPage(player, 2), await readPage(player, 3)];
    expect(pages.map(({ entries }) => entries.length)).toEqual([10, 10, 3]);
    expect(pages.flatMap(({ entries }) => entries.map(({ name }) => name))).toEqual(
      Array.from({ length: 23 }, (_, index) => `Cup ${23 - index}`),
    );
    expect(await readPage(player, 4)).toEqual({ page: 4, pages: 3, entries: [] });
  });

  it.each(["0", "6", "1.5", "one", ""])("has no page %j", async (page) => {
    const { status } = await platform.ask("WoollyFox0042", { query: `?tournamentPage=${page}` });
    expect(status).toBe(400);
  });
});

// [test:player-profile/fr-011-limit#1]
it("shows the last 50 tournaments of 51", async () => {
  const player = await platform.createPlayer();
  await finish(player, 51);
  const last = await readPage(player, 5);
  expect(last.pages).toBe(5);
  expect(last.entries.at(-1)?.name).toBe("Cup 2");
});

// [test:player-profile/fr-011-unranked#1]
it("leaves out a tournament in which the player has no place", async () => {
  const [player, without] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.finalize([player], {
    entries: [player, without].map((accountId) => ({
      accountId,
      entryId: "0197f2a0-0000-7000-8000-0000000000aa",
      amount: 50,
    })),
  });
  await platform.untilDelivered();
  expect(await readPage(without)).toEqual({ page: 1, pages: 0, entries: [] });
  expect((await readPage(player)).entries).toMatchObject([{ place: 1, participants: 1 }]);
});

// [test:player-profile/fr-011-midnight#1]
it.each([
  ["2026-12-27T00:00:00.000Z", "2026-12-26"],
  ["2026-12-27T00:00:00.001Z", "2026-12-27"],
])("a tournament that ended at %s belongs to %s", async (endedAt, day) => {
  const player = await platform.createPlayer();
  await platform.finalize([player], { endedAt });
  await platform.untilDelivered();
  expect((await readPage(player)).entries).toMatchObject([{ endedOn: day }]);
});
