import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

describe("A session that the player leaves", () => {
  // [test:game-sessions/fr-016#1]
  it("is settled with the score so far, and not refunded", async () => {
    const { player, id } = await platform.startCharged();
    const server = platform.createServer(id);
    // The Game Server learns how long it waits for the player, and when it has to end the game.
    const start = await server.start();
    expect(start.body).toMatchObject({ disconnectSeconds: 60, remainingSeconds: 870 });
    for (let seconds = 0; seconds < 60; seconds += 10) {
      platform.clock.moveBy(10 * SECOND);
      expect((await server.lease({ phase: "paused" })).status).toBe(200);
    }
    await platform.sweep();
    await server.result({ outcome: "abandoned", score: 400, performance: 200 });
    expect(await platform.readSession(player, id)).toMatchObject({
      state: "settled",
      result: { outcome: "abandoned", score: 400, payout: 15 },
      refund: null,
    });
    expect((await platform.balances(player)).beads).toBe(965);
  });

  it("is settled when its time ends after 870 seconds", async () => {
    const { player, id, server } = await platform.startPlaying();
    for (let seconds = 0; seconds < 870; seconds += 10) {
      platform.clock.moveBy(10 * SECOND);
      await server.lease();
      await platform.sweep();
    }
    await server.result({ outcome: "abandoned" });
    expect((await platform.readSession(player, id)).state).toBe("settled");
  });

  // [test:game-sessions/fr-016-offer#1]
  it("counts as defeated if a continue was offered", async () => {
    const { player, id, server } = await platform.startPlaying();
    await server.askForOffer(1);
    platform.clock.moveBy(10 * SECOND);
    await server.askForOffer(1);
    expect((await platform.readSession(player, id)).state).toBe("awaiting_continue");
    await server.result({ outcome: "defeated" });
    expect(await platform.readSession(player, id)).toMatchObject({
      state: "settled",
      offer: null,
      result: { outcome: "defeated", payout: 54 },
    });
  });
});
