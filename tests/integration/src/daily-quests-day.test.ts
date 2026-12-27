import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { FIXED, startQuests, summarize, type TestQuests } from "./daily-quests-fixtures.ts";

const GAMES = ["alpha", "bravo", "comet", "delta"];

let platform: TestQuests;
beforeAll(async () => {
  platform = await startQuests(GAMES);
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(() => platform.moveTo("2027-01-14T12:00:00.000Z"));

// [test:daily-quests/fr-001#1]
it("A day has one easy, one medium and one hard quest of different kinds", async () => {
  for (let count = 0; count < 12; count += 1) {
    const player = await platform.createRegular();
    const { quests } = await platform.read(player);
    expect(quests.map(({ difficulty }) => difficulty)).toEqual(["easy", "medium", "hard"]);
    expect(new Set(quests.map(({ kind }) => kind)).size).toBe(3);
    expect(quests.every(({ reason }) => reason !== "first_steps")).toBe(true);
    expect(await platform.readStored(player)).toHaveLength(3);
  }
});

// [test:daily-quests/fr-002#1]
describe("The quests of a day exist after the first request or the first session", () => {
  it("and count what was settled before the player first looked", async () => {
    const player = await platform.createPlayer();
    await platform.store(player, [{ performance: 300, chargedAt: "2027-01-14T00:00:00.000Z" }]);
    expect(await platform.readStored(player)).toEqual([]);
    const { quests } = await platform.read(player);
    expect(quests.map(({ progress }) => progress)).toEqual([1, 300, 300]);
  });

  it("without any request", async () => {
    const player = await platform.createPlayer();
    await platform.play(player, { performance: 300 });
    expect(await platform.readStored(player)).toHaveLength(3);
  });

  it("and do not change when a result of the day before arrives", async () => {
    const player = await platform.createPlayer();
    const before = await platform.read(player);
    const yesterday = "2027-01-13T20:00:00.000Z";
    const late = Array.from({ length: 6 }, () => ({ performance: 900, chargedAt: yesterday }));
    await platform.play(player, ...late);
    expect(await platform.read(player)).toEqual(before);
  });
});

// [test:daily-quests/fr-002-concurrent#1]
it("20 requests at the same moment ask for the quests of a new day", async () => {
  const player = await platform.createRegular();
  const [first, ...others] = await Promise.all(
    Array.from({ length: 20 }, () => platform.read(player)),
  );
  expect(first?.quests).toHaveLength(3);
  for (const other of others) expect(other).toEqual(first);
  expect(await platform.readStored(player)).toHaveLength(3);
});

// [test:daily-quests/fr-002-late#1]
it("The first session of a day is settled after midnight, and nobody opened the quests", async () => {
  const player = await platform.createPlayer();
  await platform.moveTo("2027-01-15T00:10:00.000Z");
  await platform.play(player, { performance: 700, chargedAt: "2027-01-14T23:50:00.000Z" });
  expect(await platform.readStored(player)).toEqual([
    { day: "2027-01-14", difficulty: "easy", kind: "play_sessions", state: "open" },
    { day: "2027-01-14", difficulty: "medium", kind: "total_performance", state: "open" },
    { day: "2027-01-14", difficulty: "hard", kind: "reach_performance", state: "completed" },
  ]);
  const today = await platform.read(player);
  expect(today.day).toBe("2027-01-15");
  expect(today.quests.map(({ progress }) => progress)).toEqual([0, 0, 0]);
});

// [test:daily-quests/fr-017#1]
describe("A player gets quests, rewards, reasons and the end of the day", () => {
  it("as somebody new", async () => {
    const player = await platform.createPlayer();
    const common = {
      id: expect.any(String),
      day: "2027-01-14",
      game: null,
      progress: 0,
      state: "open",
      reason: "first_steps",
      completedAt: null,
    };
    expect(await platform.read(player)).toEqual({
      day: "2027-01-14",
      endsAt: "2027-01-15T00:00:00.000Z",
      serverTime: "2027-01-14T12:00:00.000Z",
      replacementAvailable: true,
      quests: [
        {
          ...common,
          difficulty: "easy",
          kind: "play_sessions",
          text: "Finish paid games, {target} in total",
          target: 2,
          reward: { stitches: 60, xp: 50 },
        },
        {
          ...common,
          difficulty: "medium",
          kind: "total_performance",
          text: "Collect a performance of {target} in all games together",
          target: 1000,
          reward: { stitches: 90, xp: 50 },
        },
        {
          ...common,
          difficulty: "hard",
          kind: "reach_performance",
          text: "Reach a performance of {target} in one game of your choice",
          target: 500,
          reward: { stitches: 150, xp: 50 },
        },
      ],
    });
  });

  it("with the title of the game that a quest names", async () => {
    const quests = [];
    for (let count = 0; count < 12; count += 1) {
      quests.push(...(await platform.read(await platform.createRegular())).quests);
    }
    const named = quests.filter(({ game }) => game !== null);
    expect(named.length).toBeGreaterThan(0);
    for (const { game, text } of named) {
      expect(game?.title).toBe(`Game ${game?.id}`);
      expect(text).toContain("{game}");
    }
  });

  it("and, for one session, only what it completed", async () => {
    const player = await platform.createPlayer();
    const [first, second] = await platform.play(
      player,
      { performance: 100 },
      { performance: 600, chargedAt: "2027-01-14T12:00:01.000Z" },
    );
    const ask = async (id = "") =>
      (await platform.read(player, `?gameSessionId=${id}`)).quests.map(summarize);
    expect(await ask(first?.gameSessionId)).toEqual([]);
    expect(await ask(second?.gameSessionId)).toEqual([FIXED[0], FIXED[2]]);
    const other = await platform.createPlayer();
    const answer = await platform.read(other, `?gameSessionId=${second?.gameSessionId}`);
    expect(answer.quests).toEqual([]);
  });

  it("but nobody without a sign-in, and nothing for a wrong session", async () => {
    expect(await platform.request("GET", "/v1/quests")).toMatchObject({ status: 401 });
    const player = await platform.createPlayer();
    const { status, body } = await platform.request("GET", "/v1/quests?gameSessionId=7", {
      player,
    });
    expect(status).toBe(400);
    expect(body).toMatchObject({ error: { code: "invalid_request" } });
  });
});
