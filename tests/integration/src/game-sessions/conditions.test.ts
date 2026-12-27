import { randomUUIDv7 } from "node:crypto";

import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode, readDetails } from "../identity/start-identity.ts";
import { describeCharge } from "./charge.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** Expects a refusal that charged nothing and left no session. */
async function expectRefusal(player: string, change: object, status: number, code: string) {
  const answer = await platform.ask(player, change);
  expect([answer.status, readCode(answer)]).toEqual([status, code]);
  expect(await platform.readLedger(player)).toHaveLength(1);
  return answer;
}

const inAnHour = () => new Date(platform.clock().getTime() + 3600 * SECOND);

describe("A paid session", () => {
  // [test:game-sessions/fr-004#1]
  it("is only started for a player who may act, and for a published game", async () => {
    const guest = await platform.request("POST", "/v1/game-sessions", {
      body: { gameId: "meteor-rush", stake: 50, tournamentId: null },
    });
    expect([guest.status, readCode(guest)]).toEqual([401, "sign_in_required"]);

    const blocked = await platform.createPlayer();
    await platform.block(blocked);
    await expectRefusal(blocked, {}, 403, "account_blocked");

    const player = await platform.createPlayer();
    await expectRefusal(player, { gameId: "unknown-game" }, 409, "game_not_available");
    await platform.hideGame();
    await expectRefusal(player, {}, 409, "game_not_available");
    await platform.showGame();
    await platform.start(player);
  });

  // [test:game-sessions/fr-004-tournament#1]
  it("needs an entry, a game of the tournament, and a tournament that runs at the instant of the charge", async () => {
    const player = await platform.createPlayer();
    const endsAt = inAnHour();
    const settings = { endsAt, entries: [player] };
    const refuse = async (tournamentId: string, reason: string) => {
      const answer = await expectRefusal(player, { tournamentId }, 409, "tournament_not_available");
      expect(readDetails(answer)).toEqual({ reason });
    };
    await refuse(await platform.createTournament({ endsAt, entries: [] }), "not_entered");
    const other = await platform.createTournament({ ...settings, gameIds: ["other"] });
    await refuse(other, "game_not_included");

    const tournamentId = await platform.createTournament(settings);
    // The start waits for the start lock while the tournament ends.
    const letGo = await platform.holdStarts();
    const start = platform.ask(player, { tournamentId });
    await platform.untilWaiting(1);
    platform.clock.moveTo(endsAt);
    await letGo();
    const answer = await start;
    expect([answer.status, readDetails(answer)]).toEqual([409, { reason: "not_running" }]);
    expect((await platform.balances(player)).beads).toBe(1000);

    const next = await platform.createTournament({ ...settings, endsAt: inAnHour() });
    const { session } = await platform.start(player, { tournamentId: next });
    expect(session.tournamentId).toBe(next);
  });

  // [test:game-sessions/fr-004-finalizing#1]
  it("waits for a tournament that is being finalized without holding up others", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    const tournamentId = await platform.createTournament({ endsAt: inAnHour(), entries: [player] });
    const letGo = await platform.hold(
      sql`select from public.test_tournament where id = ${tournamentId} for update`,
    );
    const waiting = platform.ask(player, { tournamentId });
    await platform.untilWaiting(1);
    expect((await platform.ask(other)).status).toBe(201);
    await letGo();
    expect((await waiting).status).toBe(201);
  });

  it("gives up after 5 seconds, and can be started with the same key", async () => {
    const player = await platform.createPlayer();
    const letGo = await platform.holdStarts();
    const key = randomUUIDv7();
    const answer = await platform.ask(player, {}, key);
    expect([answer.status, readCode(answer)]).toEqual([503, "unavailable"]);
    expect((await platform.balances(player)).beads).toBe(1000);
    await letGo();
    expect((await platform.ask(player, {}, key)).status).toBe(201);
  });

  // [test:game-sessions/fr-004-switch#1]
  it("is not started while an administrator has switched them off, and an open one goes on", async () => {
    const open = await platform.startPlaying();
    await platform.switchPaidSessions("closed");
    const player = await platform.createPlayer();
    await expectRefusal(player, {}, 503, "part_closed");
    expect((await open.server.lease()).status).toBe(200);
    expect((await open.server.result()).status).toBe(200);
    await platform.switchPaidSessions("open");
    await platform.start(player);
  });
});

describe("The limits of starts", () => {
  // [test:game-sessions/fr-005#1]
  it("allow 10 starts within 60 seconds", async () => {
    const player = await platform.createPlayer();
    for (let count = 0; count < 10; count += 1) {
      const { session } = await platform.start(player);
      await platform.cancel(player, session.id);
      platform.clock.moveBy(SECOND);
    }
    const answer = await platform.ask(player);
    expect([answer.status, readCode(answer)]).toEqual([429, "rate_limited"]);
    // The first start was 10 seconds ago.
    expect(answer.headers.get("retry-after")).toBe("50");
    expect((await platform.balances(player)).beads).toBe(1000);
    platform.clock.moveBy(49 * SECOND);
    expect((await platform.ask(player)).status).toBe(429);
    platform.clock.moveBy(SECOND);
    expect((await platform.ask(player)).status).toBe(201);
  });
});

// [test:game-sessions/fr-005-capacity#1]
it("Two players start while 119 sessions are open, and one of them is refused", async () => {
  await using arena = await startSessions();
  const charges = Array.from({ length: 119 }, () => describeCharge(randomUUIDv7(), arena.clock()));
  await arena.database.insertInto("platform.game_session").values(charges).execute();
  const players = [await arena.createPlayer(), await arena.createPlayer()];
  const letGo = await arena.holdStarts();
  const starts = players.map((player) => arena.ask(player));
  await arena.untilWaiting(2);
  await letGo();
  const answers = await Promise.all(starts);
  expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([201, 409]));
  const refused = answers.find(({ status }) => status === 409);
  expect(refused && readCode(refused)).toBe("arena_full");
  const balances = await Promise.all(players.map((player) => arena.balances(player)));
  expect(new Set(balances.map(({ beads }) => beads))).toEqual(new Set([1000, 950]));
});
