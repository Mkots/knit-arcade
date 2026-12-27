import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startProfiles, type TestProfiles } from "./player-profile-support.ts";
import { describeItem, shippedId } from "./shop-support.ts";

let platform: TestProfiles;
beforeAll(async () => {
  platform = await startProfiles();
});
afterAll(() => platform[Symbol.asyncDispose]());

const DEFAULTS = {
  avatarId: shippedId(1),
  frameId: shippedId(4),
  backgroundId: shippedId(5),
};

/** A player who owns one more item of each type. */
async function createCollector() {
  const player = await platform.createPlayer();
  const [avatarId, frameId, backgroundId] = [
    await platform.addItem({ name: { en: "Pocket Otter" } }),
    await platform.addItem({ type: "frame", name: { en: "Silk Hem" } }),
    await platform.addItem({
      type: "background",
      name: { en: "Attic" },
      picture: { ...describeItem().picture, width: 1536, height: 512 },
    }),
  ];
  const owned = { avatarId, frameId, backgroundId };
  for (const id of Object.values(owned)) await platform.grant(player, id, `level:${id}`);
  return { player, owned };
}

const readWorn = async (player: string) => (await platform.readOwn(player)).appearance;

// [test:player-profile/fr-002#1]
describe("A chosen combination", () => {
  it("is on the public profile as soon as it is saved", async () => {
    const { player, owned } = await createCollector();
    expect(await platform.wear(player, owned)).toEqual({ status: 200, appearance: owned });
    const { appearance } = await platform.readProfile(await platform.nicknameOf(player));
    expect(appearance).toMatchObject({
      avatar: {
        name: "Pocket Otter",
        picture: { url: "https://assets.example/media/public/cms/pocket-otter.webp" },
      },
      frame: { name: "Silk Hem" },
      background: { name: "Attic" },
    });
  });

  it("can have an item that is no longer for sale", async () => {
    const { player, owned } = await createCollector();
    await platform.wear(player, owned);
    await platform.publish(owned.avatarId, 2, null);
    expect(await readWorn(player)).toEqual(owned);
    const { appearance } = await platform.readProfile(await platform.nicknameOf(player));
    expect(appearance.avatar?.name).toBe("Pocket Otter");
    await platform.wear(player, DEFAULTS);
    expect(await platform.wear(player, owned)).toMatchObject({ status: 200 });
  });

  it("is chosen from everything the player owns, by type and name", async () => {
    const { player, owned } = await createCollector();
    const { items } = await platform.readOwn(player);
    expect(items.map(({ type, name }) => `${type} ${name}`)).toEqual([
      "avatar Button Fox",
      "avatar Pocket Otter",
      "avatar Thimble Mouse",
      "avatar Woolly Owl",
      "frame Plain Hem",
      "frame Silk Hem",
      "background Attic",
      "background Linen Room",
    ]);
    expect(items.find(({ id }) => id === owned.avatarId)?.starter).toBe(false);
    expect(items.find(({ id }) => id === DEFAULTS.avatarId)?.starter).toBe(true);
  });

  it("belongs to an active player and names all three items", async () => {
    const player = await platform.createPlayer();
    expect((await platform.request("GET", "/v1/profile")).status).toBe(401);
    expect(
      (await platform.request("PUT", "/v1/profile/appearance", { body: DEFAULTS })).status,
    ).toBe(401);
    const { backgroundId: _, ...incomplete } = DEFAULTS;
    expect(await platform.wear(player, incomplete)).toMatchObject({
      status: 400,
      code: "invalid_request",
    });
    await platform.block(player);
    expect(await platform.wear(player, DEFAULTS)).toMatchObject({
      status: 403,
      code: "account_blocked",
    });
    expect((await platform.request("GET", "/v1/profile", { player })).status).toBe(403);
  });
});

// [test:player-profile/fr-002-tabs#1]
it("stores one of two appearances completely that are saved at the same time", async () => {
  const { player, owned } = await createCollector();
  const saved = await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      platform.wear(player, index % 2 === 0 ? owned : DEFAULTS),
    ),
  );
  expect(saved.every(({ status }) => status === 200)).toBe(true);
  expect([owned, DEFAULTS]).toContainEqual(await readWorn(player));

  // The one that gets the account later wins.
  const isHeld = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const holding = platform.run(async (tx) => {
    await platform.accounts.requireActiveAccount(tx, player);
    isHeld.resolve();
    await release.promise;
  });
  await isHeld.promise;
  const first = platform.wear(player, owned);
  await platform.untilWaiting(1);
  const second = platform.wear(player, DEFAULTS);
  await platform.untilWaiting(2);
  release.resolve();
  await Promise.all([holding, first, second]);
  expect(await readWorn(player)).toEqual(DEFAULTS);
});

// [test:player-profile/fr-003#1]
describe("An item that the player does not own", () => {
  it("is refused with its place, whether it exists or not", async () => {
    const player = await platform.createPlayer();
    const { owned: others } = await createCollector();
    for (const avatarId of [others.avatarId, shippedId(6), randomUUID()]) {
      expect(await platform.wear(player, { ...DEFAULTS, avatarId })).toEqual({
        status: 409,
        code: "item_not_owned",
        details: { place: "avatar" },
      });
    }
    expect(await readWorn(player)).toEqual(DEFAULTS);
  });

  it("is named by the first wrong place", async () => {
    const player = await platform.createPlayer();
    const wrong = { ...DEFAULTS, backgroundId: randomUUID(), frameId: randomUUID() };
    expect(await platform.wear(player, wrong)).toMatchObject({ details: { place: "frame" } });
  });
});

// [test:player-profile/fr-003-place#1]
it("refuses an avatar in the place of the frame", async () => {
  const player = await platform.createPlayer();
  expect(await platform.wear(player, { ...DEFAULTS, frameId: shippedId(2) })).toEqual({
    status: 409,
    code: "item_type_mismatch",
    details: { place: "frame" },
  });
  expect(await readWorn(player)).toEqual(DEFAULTS);
});

// [test:player-profile/fr-003-whole#1]
it("changes nothing if only one of the items is not owned", async () => {
  const { player, owned } = await createCollector();
  const mixed = { ...DEFAULTS, avatarId: owned.avatarId, frameId: shippedId(7) };
  expect(await platform.wear(player, mixed)).toEqual({
    status: 409,
    code: "item_not_owned",
    details: { place: "frame" },
  });
  expect(await readWorn(player)).toEqual(DEFAULTS);
});
