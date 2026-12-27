import { errorEnvelopeSchema, publicProfileSchema } from "@knit-arcade/contracts";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { dataOf, startProfiles, type TestProfiles } from "./player-profile-support.ts";

let platform: TestProfiles;
beforeAll(async () => {
  platform = await startProfiles();
  await platform.addGame("meteor-rush", { title: { en: "Meteor Rush" } });
});
afterEach(() => platform.broken.clear());
afterAll(() => platform[Symbol.asyncDispose]());

/** Every name of a field in a value, with the way to it. */
function listFields(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((each) => listFields(each, `${path}[]`));
  if (typeof value !== "object" || value === null) return [path];
  return Object.entries(value).flatMap(([name, each]) => listFields(each, `${path}.${name}`));
}

const listCosmetic = (place: string): string[] =>
  ["name", "picture.alt", "picture.height", "picture.url", "picture.width"].map(
    (field) => `.appearance.${place}.${field}`,
  );

// [test:player-profile/fr-004#1]
describe("The public profile", () => {
  it("has exactly the allowed fields", async () => {
    const player = await platform.createPlayer();
    await platform.settle(player);
    await platform.finalize([player]);
    platform.setAchievements(player, [{ title: { en: "First Stitch" }, tier: "gold" }]);
    await platform.untilDelivered();
    const nickname = await platform.nicknameOf(player);
    const { status, headers, body } = await platform.ask(nickname);
    expect(status).toBe(200);
    expect(headers.get("cache-control")).toBe("private, no-store");
    expect(publicProfileSchema.parse(body)).toMatchObject({ nickname, registeredIn: "2027-01" });
    expect([...new Set(listFields(body))].toSorted()).toEqual(
      [
        ".nickname",
        ...listCosmetic("avatar"),
        ...listCosmetic("frame"),
        ...listCosmetic("background"),
        ".registeredIn",
        ".level.status",
        ".level.data.season.id",
        ".level.data.season.name",
        ".level.data.level",
        ".games.status",
        ".games.data[].gameId",
        ".games.data[].title",
        ".games.data[].offered",
        ".games.data[].sessions",
        ".games.data[].bestScore",
        ".games.data[].bestPerformance",
        ".tournaments.status",
        ".tournaments.data.page",
        ".tournaments.data.pages",
        ".tournaments.data.entries[].name",
        ".tournaments.data.entries[].games[]",
        ".tournaments.data.entries[].place",
        ".tournaments.data.entries[].participants",
        ".tournaments.data.entries[].endedOn",
        ".achievements.status",
        ".achievements.data[].title",
        ".achievements.data[].tier",
      ].toSorted(),
    );
  });

  // [test:player-profile/fr-004-empty#1]
  it("of a new player has the first level and empty lists", async () => {
    const player = await platform.createPlayer();
    expect(await platform.readProfile(await platform.nicknameOf(player))).toMatchObject({
      level: { status: "available", data: { level: 1 } },
      games: { status: "available", data: [] },
      tournaments: { status: "available", data: { page: 1, pages: 0, entries: [] } },
      achievements: { status: "available", data: [] },
    });
  });

  it("has all other parts while one of them fails", async () => {
    const player = await platform.createPlayer();
    await platform.settle(player);
    await platform.untilDelivered();
    const nickname = await platform.nicknameOf(player);
    const whole = await platform.readProfile(nickname);
    const unavailable = { status: "unavailable" };
    const nothing = { avatar: null, frame: null, background: null };
    for (const [name, change] of [
      ["levelOf", { level: unavailable }],
      ["runningSeason", { level: unavailable }],
      ["highestTiers", { achievements: unavailable }],
      ["gameTitles", { games: unavailable, tournaments: unavailable }],
      ["itemsById", { appearance: nothing }],
    ] as const) {
      platform.broken.clear();
      platform.broken.add(name);
      expect(await platform.readProfile(nickname)).toEqual({ ...whole, ...change });
    }
    expect(platform.logs()).toContain("profile part unavailable");
    expect(platform.logs()).not.toContain(player);
  });

  it("does not wait for a part that takes too long", async () => {
    const player = await platform.createPlayer();
    await platform.settle(player);
    await platform.untilDelivered();
    const nickname = await platform.nicknameOf(player);
    const isHeld = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const holding = platform.run(async (tx) => {
      await tx.schema.alterTable("platform.player_game_statistics").renameTo("held").execute();
      isHeld.resolve();
      await release.promise;
      throw new Error("Nothing is renamed");
    });
    await isHeld.promise;
    const profile = await platform.readProfile(nickname);
    release.resolve();
    await expect(holding).rejects.toThrow("Nothing is renamed");
    expect(profile.games).toEqual({ status: "unavailable" });
    expect(profile.tournaments.status).toBe("available");
  });
});

describe("The level on the profile", () => {
  // [test:player-profile/fr-005#1]
  it("is the one of the current season, with its name", async () => {
    const player = await platform.createPlayer();
    platform.setLevel(player, "2027-01", 7);
    platform.setLevel(player, "2026-12", 31);
    const { level } = await platform.readProfile(await platform.nicknameOf(player));
    expect(dataOf(level)).toEqual({ season: { id: "2027-01", name: "Frosty Wool" }, level: 7 });
  });

  // [test:player-profile/fr-005-season#1]
  it("starts again in the first minute of a new season, and nothing else changes", async () => {
    const player = await platform.createPlayer();
    platform.setLevel(player, "2027-01", 7);
    platform.setAchievements(player, [{ title: { en: "First Stitch" }, tier: "silver" }]);
    await platform.settle(player);
    await platform.finalize([player]);
    await platform.untilDelivered();
    const nickname = await platform.nicknameOf(player);
    const before = await platform.readProfile(nickname);
    const now = platform.clock();
    platform.clock.moveTo(new Date("2027-02-01T00:00:30.000Z"));
    const after = await platform.readProfile(nickname);
    platform.clock.moveTo(now);
    expect(after).toEqual({
      ...before,
      level: {
        status: "available",
        // A season without a name is called after its month.
        data: { season: { id: "2027-02", name: "February 2027" }, level: 1 },
      },
    });
  });
});

// [test:player-profile/fr-012#1]
it("shows the highest tier of each achievement, and nothing about the others", async () => {
  const player = await platform.createPlayer();
  platform.setAchievements(player, [
    { title: { en: "First Stitch" }, tier: "gold" },
    { title: { en: "Night Owl" }, tier: "bronze" },
  ]);
  const { achievements } = await platform.readProfile(await platform.nicknameOf(player));
  expect(dataOf(achievements)).toEqual([
    { title: "First Stitch", tier: "gold" },
    { title: "Night Owl", tier: "bronze" },
  ]);
});

// [test:player-profile/fr-006#1]
it("is the same for a guest, another player and its owner", async () => {
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.settle(player);
  await platform.untilDelivered();
  const nickname = await platform.nicknameOf(player);
  const { body } = await platform.ask(nickname);
  expect((await platform.ask(nickname, { player: other })).body).toEqual(body);
  expect((await platform.ask(nickname, { player })).body).toEqual(body);
});

// [test:player-profile/fr-006-case#1]
it("is found whatever the upper and lower case of the nickname", async () => {
  const player = await platform.createPlayer();
  await platform.database
    .updateTable("platform.account")
    .set({ nickname: "WoollyFox0042", nickname_key: "woollyfox0042" })
    .where("id", "=", player)
    .execute();
  const { body } = await platform.ask("WoollyFox0042");
  expect(body).toMatchObject({ nickname: "WoollyFox0042" });
  expect((await platform.ask("woollyfox0042")).body).toEqual(body);
  expect((await platform.ask("WOOLLYFOX0042")).body).toEqual(body);
});

// [test:player-profile/fr-007#1]
it("looks the same for an unknown, a blocked and a deleted player", async () => {
  const [blocked, closed] = [await platform.createPlayer(), await platform.createPlayer()];
  const names = [await platform.nicknameOf(blocked), await platform.nicknameOf(closed)];
  await platform.block(blocked);
  await platform.close(closed);
  const answers = await Promise.all(
    [...names, "Nobody0000", "no\u0000body", "../profile", "a".repeat(300), "%"].map((nickname) =>
      platform.ask(nickname),
    ),
  );
  for (const { status, body } of answers) {
    expect(status).toBe(404);
    const { requestId: _, ...error } = errorEnvelopeSchema.parse(body).error;
    expect(error).toEqual({
      code: "not_found",
      message: "The requested resource does not exist",
    });
  }
});

// [test:player-profile/fr-007-block#1]
it("disappears with the first request of a block, and returns when it ends", async () => {
  const player = await platform.createPlayer();
  const nickname = await platform.nicknameOf(player);
  const statusNow = async () => (await platform.ask(nickname)).status;
  expect(await statusNow()).toBe(200);
  await platform.block(player);
  const start = platform.clock().getTime();
  await platform.database
    .updateTable("platform.account_block")
    .set({ ends_at: new Date(start + 60 * 60 * 1000) })
    .where("account_id", "=", player)
    .execute();
  expect(await statusNow()).toBe(404);
  platform.clock.moveBy(60 * 60 * 1000 - 1);
  expect(await statusNow()).toBe(404);
  platform.clock.moveBy(1);
  expect(await statusNow()).toBe(200);
});
