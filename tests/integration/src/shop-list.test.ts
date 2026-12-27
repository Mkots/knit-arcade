import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { MEDIA_URL, startShop, type TestShop } from "./shop-support.ts";

const NOW = new Date("2027-01-04T18:00:00.000Z");
const at = (offset: number): string => new Date(NOW.getTime() + offset).toISOString();

let platform: TestShop;
beforeAll(async () => {
  platform = await startShop();
});
beforeEach(async () => {
  platform.clock.moveTo(NOW);
  await platform.switchTo("open");
  await platform.database
    .updateTable("platform.item")
    .set({ state: "withdrawn" })
    .where("origin", "=", "shop")
    .execute();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readNames = async (query = ""): Promise<string[]> =>
  (await platform.readShop(undefined, query)).items.map(({ name }) => name);

// [test:shop/fr-003#1]
describe("The shop", () => {
  it("offers exactly the published items within their time of sale", async () => {
    await platform.addItem({ name: { en: "Starts now" }, saleStartsAt: at(0) });
    await platform.addItem({ name: { en: "Starts soon" }, saleStartsAt: at(1) });
    await platform.addItem({
      name: { en: "Ends soon" },
      saleStartsAt: at(-2000),
      saleEndsAt: at(1),
    });
    await platform.addItem({
      name: { en: "Ends now" },
      saleStartsAt: at(-2000),
      saleEndsAt: at(0),
    });
    await platform.addItem({ name: { en: "For a level" }, origin: "level", saleStartsAt: null });
    const withdrawn = await platform.addItem({ name: { en: "Withdrawn" } });
    await platform.publish(withdrawn, 2, null);

    expect(await readNames()).toEqual(["Starts now", "Ends soon"]);
    platform.clock.moveBy(1);
    expect(await readNames()).toEqual(["Starts soon", "Starts now"]);
    platform.clock.moveBy(-2);
    expect(await readNames()).toEqual(["Ends now", "Ends soon"]);
  });

  it("puts the latest start first, and then orders by name", async () => {
    await platform.addItem({ name: { en: "Birch" }, saleStartsAt: at(-10) });
    await platform.addItem({ name: { en: "Alder" }, saleStartsAt: at(-10) });
    await platform.addItem({ name: { en: "Zinnia" }, saleStartsAt: at(-5) });
    expect(await readNames()).toEqual(["Zinnia", "Alder", "Birch"]);
  });

  it("filters by type, and refuses a type that does not exist", async () => {
    await platform.addItem({ name: { en: "An avatar" } });
    await platform.addItem({ name: { en: "A frame" }, type: "frame" });
    expect(await readNames("?type=frame")).toEqual(["A frame"]);
    expect(await readNames("?type=background")).toEqual([]);
    expect(await platform.request("GET", "/v1/shop?type=hat")).toMatchObject({
      status: 400,
      body: { error: { code: "invalid_request" } },
    });
  });
});

it("chooses the language of the texts, with English where a translation is missing", async () => {
  const id = await platform.addItem({
    name: { en: "Otter" },
    description: { en: "Keeps a button." },
  });
  // Publications have no second language yet.
  await platform.database
    .updateTable("platform.item")
    .set({ name: JSON.stringify({ en: "Otter", de: "Der Otter" }) })
    .where("id", "=", id)
    .execute();
  const english = {
    id,
    type: "avatar",
    rarity: "common",
    name: "Otter",
    description: "Keeps a button.",
    picture: {
      url: `${MEDIA_URL}/public/cms/pocket-otter.webp`,
      width: 512,
      height: 512,
      alt: "A knitted otter with a pocket",
    },
    price: 1500,
    saleEndsAt: null,
  };
  const guest = { open: true, stitches: null };
  expect(await platform.readShop()).toEqual({ ...guest, items: [english] });
  expect(await platform.readShop(undefined, "?locale=de")).toEqual({
    ...guest,
    items: [{ ...english, name: "Der Otter" }],
  });
  for (const locale of ["xx", "constructor", ""]) {
    expect(await platform.readShop(undefined, `?locale=${locale}`)).toEqual({
      ...guest,
      items: [english],
    });
  }
});

it("tells a player what they own and what they lack, and is kept by no cache", async () => {
  const player = await platform.createPlayerWithStitches(3200);
  const owned = await platform.addItem({ name: { en: "A" } });
  await platform.addItem({ name: { en: "B" } });
  await platform.addItem({ name: { en: "C" }, rarity: "rare" });
  await platform.buy(player, owned);
  const { stitches, items } = await platform.readShop(player);
  expect(stitches).toBe(1700);
  expect(
    items.map(({ name, price, owned: isOwned, missing }) => [name, price, isOwned, missing]),
  ).toEqual([
    ["A", 1500, true, 0],
    ["B", 1500, false, 0],
    ["C", 5000, false, 3300],
  ]);
  const { headers } = await platform.request("GET", "/v1/shop", { player });
  expect(headers.get("cache-control")).toBe("private, no-store");
});

it("shows the collection to its player alone", async () => {
  const player = await platform.createPlayerWithStitches(1500);
  const id = await platform.addItem();
  await platform.buy(player, id);
  const [newest, ...others] = await platform.readCollection(player);
  expect(newest).toMatchObject({ id, source: "purchase", acquiredAt: NOW.toISOString() });
  expect(others).toHaveLength(5);
  expect(await platform.request("GET", "/v1/inventory")).toMatchObject({
    status: 401,
    body: { error: { code: "sign_in_required" } },
  });
  await platform.block(player);
  expect(await platform.request("GET", "/v1/inventory", { player })).toMatchObject({
    status: 403,
    body: { error: { code: "account_blocked" } },
  });
});
