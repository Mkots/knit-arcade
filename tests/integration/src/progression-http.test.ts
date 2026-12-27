import { levelOf } from "@knit-arcade/api/progression";
import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startProgression, type TestProgression } from "./progression-setup.ts";

let platform: TestProgression;
beforeAll(async () => {
  platform = await startProgression();
});
afterAll(() => platform[Symbol.asyncDispose]());

it("answers with level, thresholds, all rewards and the sum of each source", async () => {
  const player = await platform.createPlayer();
  await platform.award(player, "session", { baseXp: 900 });
  await platform.award(player, "active_day");
  await platform.award(player, "tournament_participation");
  await platform.award(player, "session", { baseXp: 200 });
  const { levels, ...progression } = await platform.readProgression(player);
  expect(progression).toEqual({
    now: platform.clock().toISOString(),
    season: { id: "2027-01", endsAt: "2027-02-01T00:00:00.000Z" },
    level: 5,
    xp: 1250,
    levelXp: 1100,
    nextLevelXp: 1500,
    sources: [
      { source: "session", xp: 1100 },
      { source: "active_day", xp: 50 },
      { source: "quest", xp: 0 },
      { source: "achievement_tier", xp: 0 },
      { source: "tournament_participation", xp: 100 },
      { source: "tournament_place", xp: 0 },
    ],
  });
  expect(levels.map(({ level }) => level)).toEqual(
    Array.from({ length: 59 }, (_, index) => index + 2),
  );
  expect(levels.filter(({ state }) => state === "received")).toHaveLength(4);
  expect(levels.filter(({ item }) => item !== null)).toHaveLength(12);
  expect(levels[0]).toEqual({
    level: 2,
    xp: 200,
    state: "received",
    beads: 50,
    booster: false,
    item: null,
  });
  expect(levels[3]).toEqual({
    level: 5,
    xp: 1100,
    state: "received",
    beads: 50,
    booster: true,
    item: {
      name: "Bobbin Hedgehog",
      type: "avatar",
      compensated: false,
      image: {
        url: "https://knit-arcade.example/items/bobbin-hedgehog.webp",
        width: 512,
        height: 512,
        alt: "A hedgehog with a red bobbin stuck in its spines",
      },
    },
  });
  expect(levels.at(-1)).toMatchObject({ level: 60, xp: 97_350, state: "ahead" });
});

it("starts at level 1 without XP, and names no next level after the last one", async () => {
  const player = await platform.createPlayer();
  expect(await platform.readProgression(player)).toMatchObject({
    level: 1,
    xp: 0,
    levelXp: 0,
    nextLevelXp: 200,
  });
  await platform.award(player, "session", { baseXp: 98_000 });
  expect(await platform.readProgression(player)).toMatchObject({
    level: 60,
    xp: 98_000,
    levelXp: 97_350,
    nextLevelXp: null,
  });
});

it("is private, and nothing for a guest", async () => {
  const player = await platform.createPlayer();
  const { headers } = await platform.request("GET", "/v1/progression", { player });
  expect(headers.get("cache-control")).toBe("private, no-store");
  const { status, body } = await platform.request("GET", "/v1/progression");
  expect([status, errorEnvelopeSchema.parse(body).error.code]).toEqual([401, "sign_in_required"]);
});

it("starts again with a new season, whose level others see as well", async () => {
  const player = await platform.createPlayer();
  await platform.award(player, "session", { baseXp: 450 });
  await platform.moveTo("2027-02-01T00:00:00.000Z");
  expect(await platform.readProgression(player)).toMatchObject({
    season: { id: "2027-02" },
    level: 1,
    xp: 0,
  });
  const levels = await platform.run(async (tx) => [
    await levelOf(tx, player, "2027-01"),
    await levelOf(tx, player, "2027-02"),
  ]);
  expect(levels).toEqual([3, 1]);
});
