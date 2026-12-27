import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startProfiles, type TestProfiles } from "./player-profile-support.ts";
import { shippedId } from "./shop-support.ts";

let platform: TestProfiles;
beforeAll(async () => {
  platform = await startProfiles();
  await platform.addGame("meteor-rush", { title: { en: "Meteor Rush" } });
});
afterAll(() => platform[Symbol.asyncDispose]());

const exportProfile = (player: string): Promise<unknown> =>
  platform.run((tx) => Promise.resolve(platform.participant.exportAccount?.(tx, player)));

const NOTHING = { profiles: 0, statistics: 0, sessions: 0, tournaments: 0 };

// [test:player-profile/fr-001#1]
it("gives a new player the default appearance of the starter set", async () => {
  const player = await platform.createPlayer();
  expect((await platform.readOwn(player)).appearance).toEqual({
    avatarId: shippedId(1),
    frameId: shippedId(4),
    backgroundId: shippedId(5),
  });
  const { appearance } = await platform.readProfile(await platform.nicknameOf(player));
  expect(appearance).toMatchObject({
    avatar: { name: "Button Fox" },
    frame: { name: "Plain Hem" },
    background: { name: "Linen Room" },
  });
});

// [test:player-profile/fr-016#1]
it("exports the profile of an account, and removes all of it with the account", async () => {
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.settle(player, { score: 900, performance: 300 });
  await platform.settle(other);
  // More than the profile shows.
  for (let count = 0; count < 51; count += 1) await platform.finalize([other, player]);
  await platform.untilDelivered();
  platform.clock.moveBy(60_000);
  await platform.wear(player, {
    avatarId: shippedId(2),
    frameId: shippedId(4),
    backgroundId: shippedId(5),
  });

  const exported = await exportProfile(player);
  expect(exported).toMatchObject({
    appearance: {
      avatar: { en: "Woolly Owl" },
      frame: { en: "Plain Hem" },
      background: { en: "Linen Room" },
      changedAt: "2027-01-04T18:01:00.000Z",
    },
    games: [{ gameId: "meteor-rush", sessions: 1, bestScore: 900, bestPerformance: 300 }],
  });
  expect(exported).toHaveProperty("tournaments.length", 51);
  expect(exported).toHaveProperty("tournaments.0", {
    name: { en: "Winter Weekend" },
    gameIds: ["meteor-rush"],
    place: 2,
    participants: 2,
    endedAt: "2027-01-04T18:00:00.000Z",
  });

  const before = await platform.countRows(other);
  await platform.close(player);
  expect(await platform.countRows(player)).toEqual(NOTHING);
  expect(await platform.countRows(other)).toEqual(before);
});

// [test:player-profile/fr-016-late#1]
describe("After the deletion of an account, its profile does not return", () => {
  it("through a late report of a session or a tournament, or through a rebuild", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    await platform.close(player);
    await platform.settle(player);
    await platform.finalize([player, other]);
    await platform.untilDelivered();
    await platform.rebuild(player);
    await platform.rebuild();
    expect(await platform.countRows(player)).toEqual(NOTHING);
    // The others of the tournament have their places.
    expect(await platform.countRows(other)).toMatchObject({ tournaments: 1 });
  });

  it("through reports that wait for the deletion", async () => {
    const player = await platform.createPlayer();
    const isClosing = Promise.withResolvers<void>();
    const commit = Promise.withResolvers<void>();
    const closing = platform.run(async (tx) => {
      await platform.participant.closeAccount(tx, player);
      isClosing.resolve();
      await commit.promise;
    });
    await isClosing.promise;
    await platform.settle(player);
    await platform.finalize([player]);
    await platform.untilWaiting(2);
    commit.resolve();
    await closing;
    await platform.untilDelivered();
    expect(await platform.countRows(player)).toEqual(NOTHING);
  });
});
