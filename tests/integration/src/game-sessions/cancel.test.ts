import { randomUUID } from "node:crypto";

import { cancelledGameSessionSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

describe("A cancellation", () => {
  // [test:game-sessions/fr-009#1]
  it("returns the stake at once, and only once", async () => {
    const { player, id } = await platform.startCharged();
    const key = randomUUID();
    const answer = await platform.cancel(player, id, key);
    expect(answer.status).toBe(200);
    expect(cancelledGameSessionSchema.parse(answer.body).session).toMatchObject({
      state: "refunded",
      refund: { reason: "player_cancelled", amount: 50 },
    });
    expect((await platform.balances(player)).beads).toBe(1000);

    const again = await platform.cancel(player, id, key);
    expect([again.status, again.headers.get("idempotent-replay")]).toEqual([200, "true"]);
    const other = await platform.cancel(player, id);
    expect([other.status, readCode(other)]).toEqual([409, "not_cancellable"]);
    expect((await platform.balances(player)).beads).toBe(1000);
  });

  it("is refused without a change once the game runs, waits for a continue, or has ended", async () => {
    const { player, id, server } = await platform.startPlaying();
    const refuse = async (state: string) => {
      const answer = await platform.cancel(player, id);
      expect([answer.status, readCode(answer)]).toEqual([409, "not_cancellable"]);
      expect((await platform.readSession(player, id)).state).toBe(state);
    };
    await refuse("active");
    await server.askForOffer(1);
    await refuse("awaiting_continue");
    await server.result();
    await refuse("settled");
    expect((await platform.balances(player)).beads).toBe(1004);
  });

  it("of a session of somebody else is answered like one of an unknown session", async () => {
    const { id } = await platform.startCharged();
    const stranger = await platform.createPlayer();
    for (const each of [id, randomUUID(), "none"]) {
      const answer = await platform.cancel(stranger, each);
      expect([answer.status, readCode(answer)]).toEqual([404, "not_found"]);
    }
  });

  // [test:game-sessions/fr-009-race#1]
  it("that meets the start of the game leaves a running or a refunded session, never both", async () => {
    const ends = new Set<string>();
    for (const isStartFirst of [true, false]) {
      const { player, id } = await platform.startCharged();
      const letGo = await platform.holdSession(id);
      const requests = [() => platform.createServer(id).start(), () => platform.cancel(player, id)];
      const running = [];
      for (const request of isStartFirst ? requests : requests.toReversed()) {
        running.push(request());
        // PostgreSQL serves whoever waits longest first.
        await platform.untilWaiting(running.length);
      }
      await letGo();
      const statuses = (await Promise.all(running)).map(({ status }) => status);
      expect(statuses).toEqual([200, 409]);
      const { state } = await platform.readSession(player, id);
      const { beads } = await platform.balances(player);
      expect([state, beads]).toEqual(isStartFirst ? ["active", 950] : ["refunded", 1000]);
      ends.add(state);
    }
    expect(ends.size).toBe(2);
  });
});
