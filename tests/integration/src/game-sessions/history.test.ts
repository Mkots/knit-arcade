import { randomUUID } from "node:crypto";

import {
  type EndedGameSessions,
  endedGameSessionsSchema,
  openGameSessionsSchema,
} from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

async function readPage(player: string, cursor?: string | null): Promise<EndedGameSessions> {
  const more = cursor === undefined || cursor === null ? "" : `&cursor=${cursor}`;
  const path = `/v1/game-sessions?state=ended${more}`;
  return endedGameSessionsSchema.parse((await platform.request("GET", path, { player })).body);
}

/** Plays and cancels in turns. Two of them are charged at the same instant. */
async function playOften(player: string, count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const { session } = await platform.start(player, { stake: 10 });
    ids.unshift(session.id);
    if (index % 2 === 0) {
      const server = platform.createServer(session.id);
      await server.start();
      await server.result({ performance: 667 });
    } else await platform.cancel(player, session.id);
    if (index !== 21) platform.clock.moveBy(10 * SECOND);
  }
  return ids;
}

describe("The past sessions", () => {
  // [test:game-sessions/fr-020#1]
  it("are read in pages of 20, newest first, without the open one and those of others", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    const ids = await playOften(player, 45);
    await playOften(other, 1);

    const first = await readPage(player);
    // A session that is charged and ended meanwhile appears in none of the later pages.
    await playOften(player, 1);
    const second = await readPage(player, first.nextCursor);
    await platform.start(player);
    const third = await readPage(player, second.nextCursor);
    const pages = [first, second, third];
    expect(pages.map(({ sessions }) => sessions.length)).toEqual([20, 20, 5]);
    expect(third.nextCursor).toBeNull();
    const read = pages.flatMap(({ sessions }) => sessions.map(({ id }) => id));
    // Both sessions of the same instant are there once, in any order.
    expect(new Set(read)).toEqual(new Set(ids));
    const charges = pages.flatMap(({ sessions }) => sessions.map(({ chargedAt }) => chargedAt));
    expect(charges).toEqual(charges.toSorted().toReversed());

    const [cancelled, settled] = [second.sessions[0], second.sessions[1]].toSorted((one) =>
      one?.state === "refunded" ? -1 : 1,
    );
    expect(cancelled).toMatchObject({
      game: { id: "meteor-rush", title: "The game meteor-rush" },
      stake: 10,
      refund: { reason: "player_cancelled", amount: 10 },
      result: null,
    });
    expect(settled).toMatchObject({
      state: "settled",
      stake: 10,
      continues: [],
      result: { outcome: "defeated", score: 1728, performance: 667, payout: 10, returned: 0 },
      effects: {
        loyalty: { stitches: 10 },
        progression: { xp: 667, boosted: false, activeDayXp: 0, levels: [] },
        tournament: null,
      },
      refund: null,
    });
  });

  it("are empty for a player without one", async () => {
    const player = await platform.createPlayer();
    expect(await readPage(player)).toEqual({ sessions: [], nextCursor: null });
    const open = await platform.request("GET", "/v1/game-sessions?state=open", { player });
    expect(openGameSessionsSchema.parse(open.body)).toEqual({ sessions: [] });
  });

  it("need a valid question", async () => {
    const player = await platform.createPlayer();
    for (const query of ["", "?state=lost", "?state=ended&cursor=nothing"]) {
      const answer = await platform.request("GET", `/v1/game-sessions${query}`, { player });
      expect([answer.status, readCode(answer)]).toEqual([400, "invalid_request"]);
    }
  });
});

it("A session of somebody else is answered like one that does not exist", async () => {
  const { player, id, server } = await platform.startPlaying();
  await server.result();
  const stranger = await platform.createPlayer();
  const answers = [
    await platform.request("GET", `/v1/game-sessions/${id}`, { player: stranger }),
    await platform.request("GET", `/v1/game-sessions/${randomUUID()}`, { player }),
    await platform.request("GET", "/v1/game-sessions/none", { player }),
  ];
  for (const answer of answers) {
    expect([answer.status, readCode(answer)]).toEqual([404, "not_found"]);
  }
  const guest = await platform.request("GET", `/v1/game-sessions/${id}`);
  expect([guest.status, readCode(guest)]).toEqual([401, "sign_in_required"]);
});
