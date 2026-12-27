import { afterAll, beforeAll, expect, it } from "vitest";

import {
  expectedPlaces,
  GAME,
  placesOf,
  startRankings,
  type TestRankings,
} from "./leaderboards-setup.ts";

let platform: TestRankings;
beforeAll(async () => {
  platform = await startRankings();
  await platform.addGame(GAME);
});
afterAll(() => platform[Symbol.asyncDispose]());

const read = (seasonId: string, player?: string) =>
  platform.readSeason({ query: `?season=${seasonId}`, ...(player !== undefined && { player }) });
const former = (place: number) => ({ place, player: null, level: null, xp: null, isOwn: false });

// [test:leaderboards/fr-012#1]
it("The ranking of January is read at 00:05 on 1 February", async () => {
  await platform.moveTo("2027-01-31T23:50:00.000Z");
  const [a = "", b = ""] = await platform.addPlayers(2, 1000);
  await platform.settle(a, { gameId: GAME, score: 100 });
  await platform.untilDelivered();
  await platform.leaderboards.keepOnce();
  await platform.moveTo("2027-02-01T00:05:00.000Z");
  await platform.leaderboards.keepOnce();

  const february = await platform.readSeason();
  expect(february).toEqual({
    season: { id: "2027-02", state: "running", endsAt: "2027-03-01T00:00:00.000Z" },
    entries: [],
    own: null,
  });
  expect((await platform.readGame()).entries).toEqual([]);
  const january = await read("2027-01");
  expect(january.season).toEqual({
    id: "2027-01",
    state: "provisional",
    endsAt: "2027-02-01T00:00:00.000Z",
  });
  expect(placesOf(january.entries)).toEqual(expectedPlaces([a, b]));

  // A session that was charged before midnight.
  await platform.award(b, 500, new Date("2027-01-31T23:59:59.999Z"));
  await platform.award(a, 10);
  await platform.untilDelivered();
  await platform.leaderboards.keepOnce();
  expect(placesOf((await read("2027-01")).entries)).toEqual(expectedPlaces([b, a]));
  expect(placesOf((await platform.readSeason()).entries)).toEqual(expectedPlaces([a]));
  expect(platform.countLogs("season ranking rebuilt")).toBe(2);

  // What only served the open season goes with its end.
  expect(await platform.storedKeys("rank:season:2027-01:*")).toHaveLength(3);
  await platform.finalize("2027-01", [
    { accountId: b, level: 5, xp: 1499 },
    { accountId: a, level: 4, xp: 1000 },
  ]);
  await platform.untilDelivered();
  await platform.leaderboards.keepOnce();
  await expect.poll(() => platform.storedKeys("rank:season:2027-01:*")).toEqual([]);
  expect((await read("2027-01")).season.state).toBe("final");
  const rows = await platform.database
    .selectFrom("platform.game_best_score")
    .select("season_id")
    .execute();
  expect(rows).toEqual([]);
});

// [test:leaderboards/fr-013#1]
it("A finished season shows its final places, whatever happens later", async () => {
  await platform.moveTo("2027-02-28T12:00:00.000Z");
  const players = await platform.addPlayers(130, 5000);
  await platform.moveTo("2027-03-01T00:20:00.000Z");
  await platform.finalize(
    "2027-02",
    players.map((accountId, index) => ({ accountId, level: 10, xp: 5000 - index })),
  );
  const [first = "", second = "", blocked = ""] = players;
  const reader = players[119] ?? "";
  const before = await read("2027-02", reader);
  expect(before.season).toMatchObject({ id: "2027-02", state: "final" });
  expect(placesOf(before.entries)).toEqual(expectedPlaces(players.slice(0, 100)));
  expect(before.entries[0]).toMatchObject({ level: 10, xp: 5000, isOwn: false });
  // Only the own entry, without neighbours.
  expect(before.own).toEqual({
    place: 120,
    neighbours: [expect.objectContaining({ place: 120, level: 10, xp: 4881, isOwn: true })],
  });

  await platform.award(second, 9000);
  await platform.blockUntil(blocked, null);
  await platform.untilDelivered();
  await platform.leaderboards.keepOnce();
  const after = await read("2027-02", second);
  const [winner, runnerUp, , ...others] = before.entries;
  expect(after.entries).toEqual([winner, { ...runnerUp, isOwn: true }, former(3), ...others]);
  expect(after.own).toEqual({ place: 2, neighbours: [] });
  expect(after.entries[0]?.player?.nickname).toBe(`Purl${first.slice(-12)}`);
  const newcomer = await platform.createPlayer();
  expect((await read("2027-02", newcomer)).own).toEqual({ place: null, neighbours: [] });
});

// [test:leaderboards/fr-013-hidden#1]
it("A player of the first 100 of a finished season is deleted", async () => {
  await platform.moveTo("2027-03-20T12:00:00.000Z");
  const players = await platform.addPlayers(102, 5000);
  await platform.moveTo("2027-04-01T00:20:00.000Z");
  await platform.finalize(
    "2027-03",
    players.map((accountId, index) => ({ accountId, level: 10, xp: 5000 - index })),
  );
  const before = await read("2027-03");
  await platform.closeAccount(players[1] ?? "");
  // The last one that is shown, so that nobody follows in the list.
  await platform.closeAccount(players[99] ?? "");
  const after = await read("2027-03");
  expect(after.entries).toEqual(
    before.entries.map((entry) => ([2, 100].includes(entry.place) ? former(entry.place) : entry)),
  );
});

// [test:leaderboards/fr-013-unknown#1]
it("The seasons 2026-13, 1999-01 and the next month are asked for", async () => {
  for (const season of ["2026-13", "1999-01", "2027-05", "", "2027-1", "now"]) {
    const { status, body } = await platform.ask("season", { query: `?season=${season}` });
    expect([season, status, body]).toMatchObject([season, 404, { error: { code: "not_found" } }]);
  }
});
