import { seasonOrder } from "@knit-arcade/api/leaderboards";
import { seasonXp, seasonXpPlace } from "@knit-arcade/api/progression";
import { afterEach, beforeAll, afterAll, describe, expect, it } from "vitest";

import {
  expectedPlaces,
  placesOf,
  startRankings,
  type TestRankings,
} from "./leaderboards-setup.ts";

let platform: TestRankings;
beforeAll(async () => {
  platform = await startRankings();
});
afterAll(() => platform[Symbol.asyncDispose]());
// The next test begins without anybody in the ranking.
afterEach(async () => {
  await platform.database.deleteFrom("platform.season_progress").execute();
  await platform.lose();
});

/** Reads the same once from PostgreSQL and once from the store. */
async function readBoth(player?: string) {
  await platform.lose();
  const lasting = await platform.readSeason({ ...(player !== undefined && { player }) });
  await platform.leaderboards.keepOnce();
  const stored = await platform.readSeason({ ...(player !== undefined && { player }) });
  expect(stored).toEqual(lasting);
  return stored;
}

const at = (second: number) => new Date(Date.UTC(2027, 0, 4, 12, 0, second));

// [test:leaderboards/fr-001#1]
it("Players are ordered by XP, and at equal XP by who reached it first", async () => {
  const [a = "", b = "", c = "", d = ""] = await platform.addPlayers(4);
  await platform.setXp(a, 500, at(30));
  await platform.setXp(b, 500, at(10));
  await platform.setXp(c, 1, at(1));
  await platform.setXp(d, 501, at(59));
  // Without XP, nobody has a place.
  await platform.createPlayer();
  expect(placesOf((await readBoth()).entries)).toEqual(expectedPlaces([d, b, a, c]));

  const rows = await platform.run((tx) => seasonXp(tx, { seasonId: "2027-01" }));
  expect(rows.toReversed().toSorted(seasonOrder)).toEqual(rows);
  const places = await platform.run(async (tx) => [
    await seasonXpPlace(tx, { seasonId: "2027-01", accountId: a }),
    await seasonXpPlace(tx, { seasonId: "2027-01", accountId: a, exclude: [d] }),
    await seasonXpPlace(tx, { seasonId: "2027-01", accountId: d, exclude: [d] }),
  ]);
  expect(places).toEqual([3, 2, undefined]);
});

// [test:leaderboards/fr-001-tie#1]
it("Two players reach 500 XP in the same millisecond", async () => {
  const players = await platform.addPlayers(12);
  const instant = new Date("2027-01-04T12:00:00.123Z");
  await Promise.all(players.map((player) => platform.setXp(player, 500, instant)));
  const expected = expectedPlaces(players.toSorted());
  expect(placesOf((await readBoth()).entries)).toEqual(expected);
  // Also after another rebuild.
  expect(placesOf((await readBoth()).entries)).toEqual(expected);
});

// [test:leaderboards/fr-002#1]
it("A guest sees the first 100 of 150 players with nickname, appearance, level and XP", async () => {
  const players = await platform.addPlayers(150, 1250);
  const { season, entries, own } = await readBoth();
  expect(season).toEqual({ id: "2027-01", state: "running", endsAt: "2027-02-01T00:00:00.000Z" });
  expect(placesOf(entries)).toEqual(expectedPlaces(players.slice(0, 100)));
  expect(own).toBeNull();
  expect(entries[0]).toEqual({
    place: 1,
    player: {
      nickname: `Purl${players[0]?.slice(-12)}`,
      avatar: {
        name: "Button Fox",
        picture: {
          url: "https://knit-arcade.example/items/button-fox.webp",
          width: 512,
          height: 512,
          alt: "A felt fox with button eyes and a cream collar",
        },
      },
      frame: expect.objectContaining({ name: "Plain Hem" }),
    },
    level: 5,
    xp: 1250,
    isOwn: false,
  });
  expect(entries.at(-1)).toMatchObject({ place: 100, level: 5, xp: 1151 });
});

// [test:leaderboards/fr-003#1]
it("A player on place 130 of 150 also sees the places 128 to 132", async () => {
  const players = await platform.addPlayers(150);
  const { entries, own } = await readBoth(players[129]);
  expect(entries).toHaveLength(100);
  expect(entries.some(({ isOwn }) => isOwn)).toBe(false);
  expect(own?.place).toBe(130);
  expect(placesOf(own?.neighbours ?? [])).toEqual(expectedPlaces(players.slice(127, 132), 128));
  expect(own?.neighbours.map(({ isOwn }) => isOwn)).toEqual([false, false, true, false, false]);
});

// [test:leaderboards/fr-003-border#1]
describe("A place at a border", () => {
  it("The own places 100 and 101", async () => {
    const players = await platform.addPlayers(130);
    const last = await readBoth(players[99]);
    expect(last.own).toEqual({ place: 100, neighbours: [] });
    expect(last.entries.filter(({ isOwn }) => isOwn).map(({ place }) => place)).toEqual([100]);
    const first = await readBoth(players[100]);
    expect(first.own?.place).toBe(101);
    expect(placesOf(first.own?.neighbours ?? [])).toEqual(
      expectedPlaces(players.slice(98, 103), 99),
    );
    expect(first.entries.some(({ isOwn }) => isOwn)).toBe(false);
  });

  it("The own place is the last of 130", async () => {
    const players = await platform.addPlayers(130);
    const { own } = await readBoth(players[129]);
    expect(own?.place).toBe(130);
    expect(placesOf(own?.neighbours ?? [])).toEqual(expectedPlaces(players.slice(127), 128));
  });
});

// [test:leaderboards/fr-003-none#1]
it("A player without XP reads that they have no place yet", async () => {
  await platform.addPlayers(3);
  const player = await platform.createPlayer();
  expect((await readBoth(player)).own).toEqual({ place: null, neighbours: [] });
});

// [test:leaderboards/fr-014#1]
it("No answer contains an identifier, and a guest gets no own place", async () => {
  const players = await platform.addPlayers(130);
  await platform.addGame("yarn-chase");
  const [first = "", reader = ""] = [players[0], players[120]];
  await platform.settle(first, { gameId: "yarn-chase", score: 900 });
  await platform.settle(reader, { gameId: "yarn-chase", score: 300 });
  await platform.untilDelivered();
  await platform.leaderboards.keepOnce();
  for (const path of ["season", "games/yarn-chase"]) {
    const guest = await platform.ask(path);
    const own = await platform.ask(path, { player: reader });
    expect(guest.body).toMatchObject({ own: null });
    expect(own.body).toMatchObject({ own: { place: expect.any(Number) } });
    for (const { headers, body } of [guest, own]) {
      expect(headers.get("cache-control")).toBe("private, no-store");
      const text = JSON.stringify(body);
      // A search has a short message when it fails, unlike a comparison with the whole answer.
      expect(text.search(/[\da-f]{8}-[\da-f]{4}-/i)).toBe(-1);
      expect(text.search(/@|email|beads|"stitches"|reachedAt|settledAt/i)).toBe(-1);
    }
  }
});

it("Levels follow the XP, and unknown languages count as English", async () => {
  await platform.addPlayers(1, 97_350);
  const { entries } = await platform.readSeason({ query: "?locale=xx" });
  expect(entries[0]).toMatchObject({ level: 60, xp: 97_350 });
});
