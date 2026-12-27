import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
  await platform.passTime(120 * SECOND);
});
afterAll(() => platform[Symbol.asyncDispose]());

const readKinds = async (player: string) =>
  (await platform.readLedger(player)).map(({ kind }) => kind);

const SETTLED = ["starting_grant", "session_stake", "session_payout", "loyalty_session"];
const REFUNDED = ["starting_grant", "session_stake", "session_refund"];

describe("A session", () => {
  // [test:game-sessions/fr-018#1]
  it("ends once when result, failure and expired lease meet, and the first one is final", async () => {
    const states = new Set<string>();
    for (const first of ["result", "failure", "sweep"] as const) {
      const { player, id, server } = await platform.startPlaying();
      // The time of its lease is over, and nobody has looked yet.
      await platform.passTime(50 * SECOND);
      platform.clock.moveBy(15 * SECOND);
      const work = {
        result: () => server.result(),
        failure: () => server.failure(),
        sweep: () => platform.sweep(),
      };
      const others = (["result", "failure", "sweep"] as const).filter((name) => name !== first);
      const letGo = await platform.holdAccount(player);
      const running: Promise<unknown>[] = [];
      for (const name of [first, ...others]) {
        running.push(work[name]());
        await platform.untilWaiting(running.length);
      }
      await letGo();
      await Promise.all(running);

      const { state } = await platform.readSession(player, id);
      states.add(state);
      expect(state).toBe(first === "result" ? "settled" : "refunded");
      expect(await readKinds(player)).toEqual(state === "settled" ? SETTLED : REFUNDED);
      expect(await platform.readEvents(id)).toHaveLength(1);
      expect(await platform.readGrants(id)).toEqual(
        state === "settled" ? { loyalty: 50, progression: 720 } : {},
      );
    }
    expect(states.size).toBe(2);
  });

  it("gives a repeated result the first answer, and refuses the same identifier with other content", async () => {
    const { player, id, server } = await platform.startPlaying();
    const resultId = randomUUID();
    const answers = [
      await server.result({}, resultId),
      ...(await Promise.all([server.result({}, resultId), server.result({}, resultId)])),
    ];
    expect(answers.map(({ status, body }) => [status, body])).toEqual(
      answers.map(() => [200, { state: "settled" }]),
    );
    expect(answers.map(({ headers }) => headers.get("idempotent-replay"))).toEqual([
      null,
      "true",
      "true",
    ]);
    const changed = await server.result({ performance: 1000 }, resultId);
    expect([changed.status, readCode(changed)]).toEqual([409, "idempotency_conflict"]);
    const other = await server.result();
    expect([other.status, readCode(other)]).toEqual([409, "session_closed"]);
    expect(await readKinds(player)).toEqual(SETTLED);
    expect(await platform.readRefused(id)).toEqual([
      "result: idempotency_conflict",
      "result: session_closed",
    ]);
  });

  // [test:game-sessions/fr-018-late#1]
  it("pays nothing for a result after the refund, and records it once", async () => {
    const { player, id, server } = await platform.startPlaying();
    await platform.passTime(70 * SECOND);
    const before = await platform.readSession(player, id);
    expect(before.state).toBe("refunded");
    const resultId = randomUUID();
    for (const report of [
      () => server.result({}, resultId),
      () => server.result({}, resultId),
      server.lease,
      server.start,
      server.failure,
    ]) {
      const answer = await report();
      expect([answer.status, readCode(answer)]).toEqual([409, "session_closed"]);
    }
    expect(await platform.readSession(player, id)).toEqual(before);
    expect(await readKinds(player)).toEqual(REFUNDED);
    expect((await platform.readRefused(id)).toSorted()).toEqual([
      "failure: session_closed",
      "lease: session_closed",
      "result: session_closed",
      "start: session_closed",
    ]);
  });
});
