import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode, readDetails } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

async function endInTournament(lastsMs: number, beads = 1000) {
  const player = await platform.createPlayerWith(beads);
  const endsAt = new Date(platform.clock().getTime() + lastsMs);
  const tournamentId = await platform.createTournament({ endsAt, entries: [player] });
  const { session } = await platform.start(player, { stake: 20, tournamentId });
  const server = platform.createServer(session.id);
  await server.start();
  return { player, tournamentId, id: session.id, server };
}

describe("An extra attempt", () => {
  // [test:game-sessions/fr-012#1]
  it("is a new session with the game, stake and tournament of the ended one, for the full stake", async () => {
    const { player, tournamentId, id, server } = await endInTournament(3600 * SECOND);
    const early = await platform.ask(player, { extraAttemptOf: id });
    expect([early.status, readCode(early)]).toEqual([409, "attempt_not_available"]);

    await server.result({ performance: 0 });
    const key = randomUUID();
    const answer = await platform.ask(player, { extraAttemptOf: id }, key);
    expect(answer.status).toBe(201);
    expect((await platform.ask(player, { extraAttemptOf: id }, key)).status).toBe(200);
    expect(answer.body).toMatchObject({
      session: { game: { id: "meteor-rush" }, stake: 20, tournamentId, state: "charged" },
    });
    expect(answer.body).not.toMatchObject({ session: { id } });
    expect((await platform.balances(player)).beads).toBe(960);
    const again = await platform.ask(player, { extraAttemptOf: id });
    expect(readCode(again)).toBe("session_open");
  });

  it("is refused after the end of the tournament, and without the full stake", async () => {
    const { player, id, server } = await endInTournament(60 * SECOND);
    await server.result({ performance: 0 });
    platform.clock.moveBy(60 * SECOND);
    const answer = await platform.ask(player, { extraAttemptOf: id });
    expect([readCode(answer), readDetails(answer)]).toEqual([
      "tournament_not_available",
      { reason: "not_running" },
    ]);
    const poor = await endInTournament(3600 * SECOND, 39);
    await poor.server.result({ performance: 0 });
    const refused = await platform.ask(poor.player, { extraAttemptOf: poor.id });
    expect(readCode(refused)).toBe("insufficient_balance");
    expect((await platform.balances(poor.player)).beads).toBe(19);
  });

  it("cannot repeat a session of somebody else, or choose anything itself", async () => {
    const { id, server } = await platform.startPlaying();
    await server.result();
    const stranger = await platform.createPlayer();
    expect(readCode(await platform.ask(stranger, { extraAttemptOf: id }))).toBe(
      "attempt_not_available",
    );
    expect(readCode(await platform.ask(stranger, { extraAttemptOf: id, stake: 10 }))).toBe(
      "invalid_request",
    );
  });
});
