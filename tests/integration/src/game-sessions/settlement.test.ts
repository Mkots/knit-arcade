import { randomUUID } from "node:crypto";

import { hasPendingEvents } from "@knit-arcade/api/outbox";
import { gameSessionSettledSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

const createTournament = (...entries: string[]) =>
  platform.createTournament({
    endsAt: new Date(platform.clock().getTime() + 3600 * SECOND),
    entries,
  });

/** A running session of a player who has entered a tournament. */
async function startInTournament() {
  const player = await platform.createPlayer();
  const tournamentId = await createTournament(player);
  const { session } = await platform.start(player, { tournamentId });
  const server = platform.createServer(session.id);
  await server.start();
  return { player, tournamentId, id: session.id, server };
}

describe("A settlement", () => {
  // [test:game-sessions/fr-015#1]
  it("records the result, pays, and grants stitches, XP and tournament score together", async () => {
    const { player, tournamentId, id, server } = await startInTournament();
    const chargedAt = platform.clock();
    platform.clock.moveBy(84 * SECOND);
    const answer = await server.result();
    // The Game Server does not get to know what the result is worth.
    expect([answer.status, answer.body]).toEqual([200, { state: "settled" }]);

    expect(await platform.balances(player)).toEqual({ beads: 1004, stitches: 50 });
    expect(await platform.readGrants(id)).toEqual({
      loyalty: 50,
      progression: 720,
      tournament: 720,
    });
    expect(await platform.readSession(player, id)).toMatchObject({
      state: "settled",
      endedAt: platform.clock().toISOString(),
      manifest: null,
      result: {
        outcome: "defeated",
        score: 1728,
        performance: 720,
        durationMs: 84_200,
        spend: 50,
        payout: 54,
        returned: 0,
      },
      effects: {
        loyalty: { stitches: 50, provisional: true },
        progression: { xp: 720 },
        tournament: { performance: 720 },
      },
      refund: null,
    });
    const calls = platform.calls.filter(({ session }) => session.gameSessionId === id);
    expect(calls.map(({ name }) => name)).toEqual(["loyalty", "progression", "tournament"]);
    expect(calls[0]?.session).toEqual({
      gameSessionId: id,
      accountId: player,
      gameId: "meteor-rush",
      definitionVersion: expect.any(Number),
      tournamentId,
      chargedAt,
      settledAt: platform.clock(),
      stake: 50,
      continuesApplied: 0,
      spend: 50,
      outcome: "defeated",
      score: 1728,
      performance: 720,
      payout: 54,
      durationMs: 84_200,
    });
  });

  it("pays nothing for a performance of 0, and the spend still counts", async () => {
    const { player, id, server } = await platform.startPlaying();
    await server.result({ performance: 0, score: 0 });
    expect(await platform.balances(player)).toEqual({ beads: 950, stitches: 50 });
    expect((await platform.readSession(player, id)).result).toMatchObject({ payout: 0, spend: 50 });
  });

  // [test:game-sessions/fr-015-blocked#1]
  it("does not depend on a block of the account or a withdrawal of the game", async () => {
    const { player, id, server } = await platform.startPlaying();
    await platform.block(player);
    await platform.hideGame();
    expect((await server.lease()).status).toBe(200);
    expect((await server.result()).status).toBe(200);
    await platform.showGame();
    expect(await platform.balances(player)).toEqual({ beads: 1004, stitches: 50 });
    expect(await platform.readGrants(id)).toEqual({ loyalty: 50, progression: 720 });
  });

  // [test:game-sessions/fr-015-rollback#1]
  it.each(["loyalty", "progression", "tournament"] as const)(
    "leaves nothing behind if the %s fails, and succeeds when the result is repeated",
    async (name) => {
      const { player, id, server } = await startInTournament();
      const before = await platform.readSession(player, id);
      const resultId = randomUUID();
      platform.failAt(name);
      const failed = await server.result({}, resultId);
      expect([failed.status, readCode(failed)]).toEqual([503, "unavailable"]);
      expect(await platform.balances(player)).toEqual({ beads: 950, stitches: 0 });
      expect(await platform.readGrants(id)).toEqual({});
      expect(await platform.readEvents(id)).toEqual([]);
      expect(await platform.readSession(player, id)).toEqual(before);

      platform.failAt();
      const answer = await server.result({}, resultId);
      expect([answer.status, answer.headers.get("idempotent-replay")]).toEqual([200, null]);
      expect(await platform.balances(player)).toEqual({ beads: 1004, stitches: 50 });
      expect(await platform.readEvents(id)).toHaveLength(1);
    },
  );
});

describe("The event of a settlement", () => {
  // [test:game-sessions/fr-019#1]
  it("is stored once, and delivered to each consumer once, however often the result is repeated", async () => {
    await using arena = await startSessions();
    const received: string[] = [];
    for (const name of ["statistics", "quests"]) {
      arena.outbox.subscribe({
        name,
        events: ["game_session.settled", "game_session.refunded"],
        handle: (_, { name: event, payload }) => {
          received.push(`${name}: ${event} ${String(payload["gameSessionId"])}`);
          return Promise.resolve();
        },
      });
    }
    arena.outbox.start();
    const settled = await arena.startPlaying();
    const resultId = randomUUID();
    await Promise.all([1, 2, 3].map(() => settled.server.result({}, resultId)));
    const refunded = await arena.startPlaying();
    await refunded.server.failure();
    await refunded.server.failure();
    await expect
      .poll(() =>
        arena.run((tx) => hasPendingEvents(tx, { occurredBefore: new Date("2100-01-01") })),
      )
      .toBe(false);
    expect(received.toSorted()).toEqual(
      [
        `quests: game_session.refunded ${refunded.id}`,
        `quests: game_session.settled ${settled.id}`,
        `statistics: game_session.refunded ${refunded.id}`,
        `statistics: game_session.settled ${settled.id}`,
      ].toSorted(),
    );
    expect(await arena.readEvents(settled.id)).toHaveLength(1);
    expect(await arena.readEvents(refunded.id)).toHaveLength(1);
  });

  // [test:game-sessions/fr-019-boundary#1]
  it("has the charge as its cause, also if the month ended before the settlement", async () => {
    await using arena = await startSessions();
    const chargedAt = new Date("2027-01-31T23:59:59.999Z");
    arena.clock.moveTo(chargedAt);
    const { id, server } = await arena.startPlaying();
    arena.clock.moveTo(new Date("2027-02-01T00:01:00.000Z"));
    await server.result();
    const [event] = await arena.readEvents(id);
    expect(event).toMatchObject({ name: "game_session.settled", occurredAt: chargedAt });
    expect(gameSessionSettledSchema.parse(event?.payload)).toMatchObject({
      chargedAt: "2027-01-31T23:59:59.999Z",
      settledAt: "2027-02-01T00:01:00.000Z",
    });
  });
});
