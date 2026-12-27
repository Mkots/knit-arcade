import { randomUUID } from "node:crypto";

import { highestTiers } from "@knit-arcade/api/achievements";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startAchievements, type TestAchievements } from "./achievements-fixtures.ts";
import { GAME_ID } from "./game-sessions/catalog.ts";

let platform: TestAchievements;
beforeAll(async () => {
  platform = await startAchievements();
});
beforeEach(async () => {
  await platform.clear();
  await platform.moveTo("2027-01-20T12:00:00.000Z");
});
afterAll(() => platform[Symbol.asyncDispose]());

const PICTURE = {
  path: "public/cms/owl.webp",
  width: 200,
  height: 200,
  type: "image/webp",
  bytes: 4000,
  alt: { en: "An owl made of wool" },
} as const;

// [test:achievements/fr-014#1]
it("A player gets values, tiers, rewards and ends, also for one game", async () => {
  const player = await platform.createPlayer();
  const window = { kind: "window", startsOn: "2027-01-21", endsOn: "2027-01-28" } as const;
  const ofGame = await platform.add({
    title: { en: "Star Knitter" },
    picture: PICTURE,
    metric: "best_performance",
    gameId: GAME_ID,
    period: window,
    sortOrder: 5,
    thresholds: { bronze: 400, silver: 650, gold: 900 },
  });
  await platform.add({ period: { kind: "season" }, sortOrder: 20 });
  await platform.add({ title: { en: "Early Bird" }, sortOrder: 20 });
  await platform.moveTo("2027-01-22T10:00:00.000Z");
  await platform.settle(player, { performance: 700 });
  await platform.untilDelivered();

  const list = await platform.readList(player);
  // By their order, and by their title where it is the same.
  expect(list.map(({ title, state, value }) => [title, state, value])).toEqual([
    ["Star Knitter", "open", 700],
    ["Early Bird", "open", 1],
    ["Night Owl", "open", 1],
  ]);
  expect(list[0]).toEqual({
    id: ofGame,
    state: "open",
    title: "Star Knitter",
    description: "Finish paid games.",
    picture: {
      url: "https://assets.example/media/public/cms/owl.webp",
      width: 200,
      height: 200,
      alt: "An owl made of wool",
    },
    metric: "best_performance",
    gameId: GAME_ID,
    minimumPerformance: null,
    period: {
      kind: "window",
      startsAt: "2027-01-21T00:00:00.000Z",
      endsAt: "2027-01-28T00:00:00.000Z",
    },
    countsFrom: "2027-01-21T00:00:00.000Z",
    value: 700,
    tiers: [
      {
        tier: "bronze",
        threshold: 400,
        reward: { stitches: 100, loyaltyBoosters: 0, xp: 100 },
        unlockedAt: "2027-01-22T10:00:00.000Z",
      },
      {
        tier: "silver",
        threshold: 650,
        reward: { stitches: 300, loyaltyBoosters: 0, xp: 250 },
        unlockedAt: "2027-01-22T10:00:00.000Z",
      },
      {
        tier: "gold",
        threshold: 900,
        reward: { stitches: 1000, loyaltyBoosters: 1, xp: 500 },
        unlockedAt: null,
      },
    ],
  });
  expect(list[2]).toMatchObject({
    period: { kind: "season", seasonId: "2027-01", endsAt: "2027-02-01T00:00:00.000Z" },
    countsFrom: "2027-01-20T12:00:00.000Z",
  });

  const ofOneGame = await platform.readList(player, `?gameId=${GAME_ID}`);
  expect(ofOneGame.map(({ id }) => id)).toEqual([ofGame]);
  expect(await platform.readList(player, "?gameId=another-game")).toEqual([]);
});

// [test:achievements/fr-014-empty#1]
it("No achievement is published", async () => {
  const player = await platform.createPlayer();
  await platform.settle(player);
  await platform.untilDelivered();
  expect(await platform.readList(player)).toEqual([]);
  expect(await platform.readList()).toEqual([]);
});

it("A guest gets the open ones without a value, and nobody else's news", async () => {
  await platform.add();
  const player = await platform.createPlayer();
  const { gameSessionId } = await platform.settle(player);
  await platform.untilDelivered();
  const [entry] = await platform.readList();
  expect(entry).toMatchObject({ state: "open", value: null });
  expect(entry?.tiers.map(({ unlockedAt }) => unlockedAt)).toEqual([null, null, null]);
  const question = `/v1/achievements?gameSessionId=${gameSessionId}`;
  expect((await platform.request("GET", question)).status).toBe(401);
  const other = await platform.createPlayer();
  expect(await platform.readList(other, `?gameSessionId=${gameSessionId}`)).toEqual([]);
  expect(await platform.readList(player, `?gameSessionId=${gameSessionId}`)).toHaveLength(1);
  const { status } = await platform.request("GET", "/v1/achievements?gameSessionId=7", { player });
  expect(status).toBe(400);
});

// [test:achievements/fr-014-hidden#1]
it("The game of an achievement with an unlocked bronze tier is hidden", async () => {
  const gameId = `game-${randomUUID().slice(0, 8)}`;
  await platform.games.publishGame(gameId);
  await platform.add({ gameId });
  const [player, idle] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.settle(player, { gameId });
  await platform.untilDelivered();
  await platform.games.publishGame(gameId, { state: "hidden" });
  expect(await platform.readList(player)).toMatchObject([
    { state: "ended", value: 1, tiers: [{ unlockedAt: expect.any(String) }, {}, {}] },
  ]);
  expect(await platform.readList(idle)).toEqual([]);
  expect(await platform.readList()).toEqual([]);
  await platform.games.publishGame(gameId);
  expect(await platform.readList(idle)).toMatchObject([{ state: "open", value: 0 }]);
});

// [test:achievements/fr-019#1]
it("The profile gets only the highest tier of each achievement", async () => {
  await platform.add({ period: { kind: "season" }, sortOrder: 20 });
  await platform.add({ title: { en: "Regular" }, metric: "active_days", sortOrder: 10 });
  await platform.add({ title: { en: "Champion" }, metric: "tournaments_won" });
  const player = await platform.createPlayer();
  const read = () => platform.run((tx) => highestTiers(tx, player));
  expect(await read()).toEqual([]);
  for (const month of ["01", "01", "01", "02"]) {
    await platform.moveTo(`2027-${month}-28T12:00:00.000Z`);
    await platform.settle(player);
  }
  await platform.untilDelivered();
  expect(await read()).toEqual([
    { title: { en: "Regular" }, tier: "silver" },
    // Gold of January, although February has only bronze.
    { title: { en: "Night Owl" }, tier: "gold" },
  ]);
});
