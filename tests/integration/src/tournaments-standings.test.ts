import { randomUUIDv7 } from "node:crypto";

import { getValkeyUrl, startValkey } from "@knit-arcade/test-services";
import { Valkey } from "iovalkey";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SECOND } from "./game-sessions/fixture.ts";
import { startTournaments, type TestTournaments } from "./tournament-fixtures.ts";

let platform: TestTournaments;
let valkey: Valkey;
const stack = new AsyncDisposableStack();
beforeAll(async () => {
  const container = await startValkey();
  stack.defer(async () => {
    await container.stop();
  });
  valkey = new Valkey(getValkeyUrl(container), { maxRetriesPerRequest: 1 });
  valkey.on("error", () => {});
  stack.defer(() => valkey.disconnect());
  platform = await startTournaments({ valkey });
  stack.use(platform);
});
afterAll(() => stack.disposeAsync());

const keyOf = (id: string) => `tournament:standings:${id}`;
/** What the 3 seconds of the copy do, without waiting for them. */
const forget = (id: string) => valkey.del(keyOf(id));

async function playAll(performances: readonly number[]) {
  const id = await platform.open();
  const players = await platform.createEntrants(id, performances.length);
  for (const [index, player] of players.entries()) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the order of the attempts matters
    await platform.play(player, id, performances[index] ?? 0);
  }
  return { id, players, names: players.map(platform.nicknameOf) };
}

// [test:tournaments/fr-010#1]
describe("A participant sees the first places and their own place", () => {
  it("as provisional, with nickname, score and attempts", async () => {
    const { id, players, names } = await playAll([200, 800, 500]);
    const page = await platform.readPage(id, players[0]);
    expect(page.standings).toEqual({
      provisional: true,
      places: [
        [2, 800],
        [3, 500],
        [1, 200],
      ].map(([number = 0, score], index) => ({
        place: index + 1,
        score,
        attempts: 1,
        prizeBeads: null,
        player: { nickname: names[number - 1], avatar: null, frame: null },
        isOwn: number === 1,
      })),
    });
    expect(page.mine).toMatchObject({ place: 3, score: 200, attempts: 1 });
    // No identifier of an account leaves the platform.
    for (const player of players) expect(JSON.stringify(page)).not.toContain(player);
  });

  it("at most 5 seconds old, without blocked and deleted players", async () => {
    const { id, players, names } = await playAll([900, 800, 700, 600]);
    const [first = "", second = "", third = ""] = players;
    expect(await platform.readPlaces(id)).toHaveLength(4);
    expect(await valkey.pttl(keyOf(id))).toBeLessThanOrEqual(3 * SECOND);
    expect(await valkey.pttl(keyOf(id))).toBeGreaterThan(0);

    await platform.block(first);
    await platform.deleteAccount(second);
    // The copy still has them, but nobody sees their names.
    expect(await platform.readPlaces(id)).toEqual([
      [names[2], 700],
      [names[3], 600],
    ]);
    await platform.play(third, id, 50);
    await forget(id);
    const page = await platform.readPage(id, third);
    expect(page.standings?.places).toMatchObject([
      { place: 1, score: 750, attempts: 2, isOwn: true },
      { place: 2, score: 600 },
    ]);
    // A block that ended counts no more.
    platform.clock.moveBy(SECOND);
    await platform.unblock(first);
    await forget(id);
    expect(await platform.readPlaces(id)).toMatchObject([[names[0], 900], [names[2], 750], {}]);
  });

  it("with their own place after the first 100", async () => {
    const id = await platform.open();
    const players = await platform.createEntrants(id, 103);
    await platform.database
      .insertInto("platform.tournament_attempt")
      .values(
        players.map((player, index) => ({
          game_session_id: randomUUIDv7(),
          tournament_id: id,
          account_id: player,
          game_id: "meteor-rush",
          charged_at: platform.clock(),
          performance: 1000 - index,
        })),
      )
      .execute();
    const page = await platform.readPage(id, players[102]);
    expect(page.standings?.places).toHaveLength(100);
    expect(page.standings?.places.at(-1)).toMatchObject({ place: 100, score: 901 });
    expect(page.mine).toMatchObject({ place: 103, score: 898, attempts: 1 });
  });

  it("and nothing before the start", async () => {
    const id = await platform.schedule({ gameIds: ["meteor-rush"] });
    expect(await platform.readPage(id)).toMatchObject({ state: "scheduled", standings: null });
  });
});

describe("The list", () => {
  it("has each tournament in its state, with pages in a stable order", async () => {
    const start = platform.clock().getTime() + SECOND;
    const ids: string[] = [];
    for (const minutes of [30, 20, 20, 40]) {
      const startsAt = new Date(start + minutes * 60 * SECOND).toISOString();
      const endsAt = new Date(start + (minutes + 60) * 60 * SECOND).toISOString();
      // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
      ids.push(await platform.schedule({ startsAt, endsAt, gameIds: ["memory-grid"] }));
    }
    const query = "state=scheduled&gameId=memory-grid&limit=2";
    const first = await platform.readList(query);
    const second = await platform.readList(`${query}&cursor=${first.nextCursor}`);
    const found = [...first.tournaments, ...second.tournaments].map(({ id }) => id);
    expect(found.toSorted()).toEqual(ids.toSorted());
    expect([found[2], found[3]]).toEqual([ids[0], ids[3]]);
    expect(second.nextCursor).toBeNull();
    const others = await platform.readList("state=scheduled&gameId=meteor-rush");
    expect(others.tournaments.map(({ id }) => id)).not.toContain(ids[0]);

    platform.clock.moveTo(new Date(start + 85 * 60 * SECOND));
    const idsIn = async (state: string) =>
      (await platform.readList(`state=${state}&gameId=memory-grid&limit=50`)).tournaments
        .map(({ id }) => id)
        .filter((id) => ids.includes(id));
    expect(new Set(await idsIn("closing"))).toEqual(new Set([ids[1], ids[2]]));
    expect(await idsIn("running")).toEqual([ids[0], ids[3]]);
    expect(await idsIn("scheduled")).toEqual([]);

    await platform.module.close();
    expect(new Set(await idsIn("ended"))).toEqual(new Set([ids[1], ids[2]]));
    platform.clock.moveBy(31 * 24 * 3600 * SECOND);
    await platform.module.close();
    expect(await idsIn("ended")).toEqual([]);
    expect(await platform.readPage(ids[1] ?? "")).toMatchObject({ state: "cancelled" });
  });

  it("refuses a state, a limit or a cursor that does not exist", async () => {
    for (const query of ["", "state=open", "state=ended&limit=51", "state=ended&cursor=abc"]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
      expect((await platform.request("GET", `/v1/tournaments?${query}`)).status).toBe(400);
    }
  });
});

// [test:tournaments/fr-011#1]
describe("The copy of the standings is removed while a tournament runs", () => {
  it("or replaced by something else, and the places are still right", async () => {
    const { id, names } = await playAll([200, 800, 500]);
    const places = [
      [names[1], 800],
      [names[2], 500],
      [names[0], 200],
    ];
    expect(await platform.readPlaces(id)).toEqual(places);
    await valkey.flushall();
    expect(await platform.readPlaces(id)).toEqual(places);
    for (const nonsense of ["{", "[]x", '[{"place":1}]']) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
      await valkey.set(keyOf(id), nonsense);
      // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
      expect(await platform.readPlaces(id)).toEqual(places);
    }
  });

  it("and the final places do not come from it", async () => {
    const { id, players } = await playAll([200, 800, 500]);
    const wrong = [{ accountId: players[0], place: 1, score: 5000, attempts: 1 }];
    await valkey.set(keyOf(id), JSON.stringify(wrong));
    await platform.moveToEnd(id);
    await platform.module.close();
    expect((await platform.readResults(id)).map(({ score }) => score)).toEqual([800, 500, 200]);
  });

  it("or does not answer at all", async () => {
    const { id, names } = await playAll([200, 800, 500]);
    valkey.disconnect();
    expect((await platform.readPlaces(id))?.[0]).toEqual([names[1], 800]);
    await platform.readPlaces(id);
    expect(platform.logs().split("standings of tournaments are not kept")).toHaveLength(2);
    await platform.moveToEnd(id);
    await platform.module.close();
    expect(await platform.readPage(id)).toMatchObject({ state: "finalized" });
  });
});
