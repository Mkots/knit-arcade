import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readCode } from "../identity/start-identity.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

type Playing = Awaited<ReturnType<TestSessions["startPlaying"]>>;

/** Expects that nothing about the session and its value changed, and that the right result is still accepted. */
async function expectRefused({ player, id, server }: Playing, result: object) {
  const before = await platform.readSession(player, id);
  const ledger = await platform.readLedger(player);
  const answer = await server.result(result);
  expect([answer.status, readCode(answer)]).toEqual([422, "invalid_result"]);
  expect(await platform.readSession(player, id)).toEqual(before);
  expect(await platform.readLedger(player)).toEqual(ledger);
  expect(await platform.readRefused(id)).toEqual(["result: invalid_result"]);
}

describe("A result", () => {
  // [test:game-sessions/fr-013#1]
  it.each([
    ["a performance of 1001", { performance: 1001 }],
    ["a performance of -1", { performance: -1 }],
    ["a performance of 1.5", { performance: 1.5 }],
    ["an outcome that does not exist", { outcome: "won" }],
    ["a score of -1", { score: -1 }],
    ["a score that is no integer", { score: 0.5 }],
    ["a score above the highest one of the game", { score: 100_001 }],
    ["a continue that nobody bought", { continuesApplied: 1 }],
  ])("is refused for %s", async (_, change) => {
    const playing = await platform.startPlaying();
    await expectRefused(playing, change);
    expect((await playing.server.result({ score: 100_000, performance: 1000 })).status).toBe(200);
  });

  it("is refused if the game was completed sooner than it can be", async () => {
    const playing = await platform.startPlaying();
    platform.clock.moveBy(5 * SECOND - 1);
    await expectRefused(playing, { outcome: "completed" });
    platform.clock.moveBy(1);
    expect((await playing.server.result({ outcome: "completed" })).status).toBe(200);
  });

  it.each(["defeated", "abandoned"])("may be %s at once", async (outcome) => {
    const { server } = await platform.startPlaying();
    expect((await server.result({ outcome })).status).toBe(200);
  });

  // [test:game-sessions/fr-013-short#1]
  it("of a game without a shortest duration may be completed after 1 second", async () => {
    const gameId = "quick-game";
    await platform.publishGame(gameId, { minDurationSeconds: 0 });
    const { player, id, server } = await platform.startPlaying({ gameId });
    platform.clock.moveBy(SECOND);
    expect((await server.result({ outcome: "completed" })).status).toBe(200);
    expect((await platform.readSession(player, id)).state).toBe("settled");
  });

  it("is judged by the limits that were in force at the charge", async () => {
    const gameId = "small-game";
    await platform.publishGame(gameId, { maxScore: 10 });
    const playing = await platform.startPlaying({ gameId });
    await platform.publishGame(gameId, { maxScore: 100 });
    await expectRefused(playing, { score: 11 });
    expect((await playing.server.result({ score: 10 })).status).toBe(200);
  });

  it("without the form of the contract is an invalid request", async () => {
    const { server } = await platform.startPlaying();
    for (const change of [
      { score: "10" },
      { metrics: { name: "text" } },
      { durationMs: 900_001 },
    ]) {
      const answer = await server.result(change);
      expect([answer.status, readCode(answer)]).toEqual([400, "invalid_request"]);
    }
  });

  it("cannot come from a browser", async () => {
    const { player, id } = await platform.startPlaying();
    for (const path of [
      `/v1/game-sessions/${id}/result`,
      `/internal/v1/game-sessions/${id}/result`,
    ]) {
      const answer = await platform.request("POST", path, { player, body: {} });
      expect(answer.status).toBe(404);
    }
  });
});
