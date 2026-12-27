import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
beforeEach(async () => {
  // The platform has worked without an interruption for a while.
  await platform.passTime(120 * SECOND);
});
afterAll(() => platform[Symbol.asyncDispose]());

describe("A technical failure", () => {
  // [test:game-sessions/fr-017#1]
  it("returns the stake and every bought continue 60 seconds after the last sign of life", async () => {
    const { player, id, server } = await platform.startPlaying({ stake: 100 });
    await server.askForOffer(1);
    expect((await platform.buyContinue(player, id, 1)).status).toBe(201);
    await server.lease({ continuesApplied: 1 });
    expect((await platform.balances(player)).beads).toBe(850);

    await platform.passTime(59 * SECOND);
    expect((await platform.readSession(player, id)).state).toBe("active");
    // At most 15 seconds after the case arose.
    await platform.passTime(11 * SECOND);
    expect(await platform.readSession(player, id)).toMatchObject({
      state: "refunded",
      continues: [{ number: 1, price: 50, state: "returned" }],
      result: null,
      refund: { reason: "lease_expired", amount: 150 },
    });
    expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: 0 });
    expect(await platform.readGrants(id)).toEqual({});
    const events = await platform.readEvents(id);
    expect(events).toMatchObject([
      { name: "game_session.refunded", payload: { amount: 150, reason: "lease_expired" } },
    ]);
  });

  it.each(["module_crash", "module_unresponsive", "server_shutdown"])(
    "that is reported as %s returns everything at once",
    async (reason) => {
      const { player, id, server } = await platform.startPlaying();
      const answer = await server.failure(reason);
      expect([answer.status, answer.body]).toEqual([200, { state: "refunded" }]);
      expect((await platform.readSession(player, id)).refund).toEqual({ reason, amount: 50 });
      expect((await platform.balances(player)).beads).toBe(1000);
      const again = await server.failure(reason);
      expect([again.status, readCode(again)]).toEqual([409, "session_closed"]);
      expect((await platform.balances(player)).beads).toBe(1000);
    },
  );

  // [test:game-sessions/fr-017-start#1]
  it("is assumed if no game starts within 120 seconds after the charge", async () => {
    const { player, id } = await platform.startCharged();
    await platform.passTime(119 * SECOND);
    expect((await platform.readSession(player, id)).state).toBe("charged");
    await platform.passTime(11 * SECOND);
    const { refund, startedAt } = await platform.readSession(player, id);
    expect([refund, startedAt]).toEqual([{ reason: "not_started", amount: 50 }, null]);
    expect((await platform.balances(player)).beads).toBe(1000);
  });

  // [test:game-sessions/fr-017-unused#1]
  it("is assumed if a start was confirmed and no page began the game, unless a new ticket does", async () => {
    const [unused, resumed] = [await platform.startPlaying(), await platform.startPlaying()];
    await platform.passTime(50 * SECOND);
    // The Game Server repeats the start for a page that returns.
    expect((await resumed.server.start()).status).toBe(200);
    await platform.passTime(20 * SECOND);
    expect(await platform.readSession(unused.player, unused.id)).toMatchObject({
      state: "refunded",
      refund: { reason: "lease_expired", amount: 50 },
    });
    expect((await platform.balances(unused.player)).beads).toBe(1000);
    expect((await platform.readSession(resumed.player, resumed.id)).state).toBe("active");
    await resumed.server.result();
  });

  // [test:game-sessions/fr-017-outage#1]
  it("waits for 90 seconds after an interruption of the platform, so that a result arrives first", async () => {
    const [ended, lost, waiting] = [
      await platform.startPlaying(),
      await platform.startPlaying(),
      await platform.startCharged(),
    ];
    // The platform does not work, so the sweeper does not look and no report arrives.
    platform.clock.moveBy(300 * SECOND);
    await platform.sweep();
    await platform.passTime(80 * SECOND);
    expect((await ended.server.result()).status).toBe(200);
    expect((await platform.balances(ended.player)).beads).toBe(1004);
    for (const { player, id } of [lost, waiting]) {
      expect((await platform.readSession(player, id)).endedAt).toBeNull();
    }
    await platform.passTime(10 * SECOND);
    for (const { player, id } of [lost, waiting]) {
      expect((await platform.readSession(player, id)).state).toBe("refunded");
      expect((await platform.balances(player)).beads).toBe(1000);
    }
  });

  it("waits for 90 seconds after the start of the platform", async () => {
    await using arena = await startSessions();
    const { player, id } = await arena.startCharged();
    arena.clock.moveBy(500 * SECOND);
    await arena.sweep();
    await arena.passTime(80 * SECOND);
    expect((await arena.readSession(player, id)).state).toBe("charged");
    await arena.passTime(10 * SECOND);
    expect((await arena.readSession(player, id)).state).toBe("refunded");
  });
});
