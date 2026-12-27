import { readFile } from "node:fs/promises";

import { DEFAULT_ITEMS, itemsById } from "@knit-arcade/api/shop";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { shippedId, startShop, type TestShop, WEB_ORIGIN } from "./shop-support.ts";

const pictures = new URL("../../../apps/web/public/", import.meta.url);

let platform: TestShop;
beforeAll(async () => {
  platform = await startShop();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readItems = () =>
  platform.database
    .selectFrom("platform.item")
    .select(["id", "type", "rarity", "origin", "is_default", "state"])
    .orderBy("id")
    .execute();

// [test:shop/fr-012#1]
describe("The starter set", () => {
  it("belongs to everybody, without a purchase, a grant or a publication", async () => {
    const player = await platform.createPlayer();
    const collection = await platform.readCollection(player);
    expect(
      collection.map(({ type, name, source, acquiredAt }) => [type, name, source, acquiredAt]),
    ).toEqual([
      ["avatar", "Button Fox", "starter", null],
      ["avatar", "Woolly Owl", "starter", null],
      ["avatar", "Thimble Mouse", "starter", null],
      ["frame", "Plain Hem", "starter", null],
      ["background", "Linen Room", "starter", null],
    ]);
    expect(await platform.readOwned(player)).toEqual([]);
  });

  it("has exactly one default for each type, which other modules know", async () => {
    const defaults = (await readItems()).filter((item) => item.is_default);
    expect(defaults.map(({ type, id }) => [type, id])).toEqual([
      ["avatar", DEFAULT_ITEMS.avatar],
      ["frame", DEFAULT_ITEMS.frame],
      ["background", DEFAULT_ITEMS.background],
    ]);
    expect(defaults.every(({ origin }) => origin === "starter")).toBe(true);
  });
});

// [test:shop/fr-019#1]
it("has twelve items for the first levels, without a publication", async () => {
  const items = (await readItems()).filter(({ origin }) => origin === "level");
  expect(items).toHaveLength(12);
  expect(items.every(({ state }) => state === "published")).toBe(true);
  const count = (key: "type" | "rarity") =>
    Object.fromEntries(
      [...Map.groupBy(items, (item) => item[key])].map(([name, group]) => [name, group.length]),
    );
  expect(count("type")).toEqual({ avatar: 4, frame: 4, background: 4 });
  expect(count("rarity")).toEqual({ common: 4, rare: 5, epic: 3 });
  // The order of the levels depends on these numbers.
  expect(items.map(({ id }) => id)).toEqual(
    Array.from({ length: 12 }, (_, index) => shippedId(index + 6)),
  );
});

it("describes every picture as the file of the web application really is", async () => {
  const items = await itemsById(
    platform.database,
    Array.from({ length: 17 }, (_, index) => shippedId(index + 1)),
  );
  expect(items.size).toBe(17);
  const paths = new Set<string>();
  for (const shipped of platform.kind.shipped ?? []) {
    const { picture } = Object(shipped.document);
    const file = await readFile(new URL(picture.path, pictures));
    expect(file.toString("latin1", 0, 4) + file.toString("latin1", 8, 12)).toBe("RIFFWEBP");
    expect({ ...readSize(file), bytes: file.length }, picture.path).toEqual({
      width: picture.width,
      height: picture.height,
      bytes: picture.bytes,
    });
    paths.add(picture.path);
  }
  expect(paths.size).toBe(17);
  const player = await platform.createPlayer();
  const [first] = await platform.readCollection(player);
  expect(first?.picture.url).toBe(`${WEB_ORIGIN}/items/button-fox.webp`);
});

/** The size of the canvas, from the first chunk of a WebP file. */
function readSize(file: Buffer): { width: number; height: number } {
  const chunk = file.toString("latin1", 12, 16);
  if (chunk === "VP8X") {
    return { width: file.readUIntLE(24, 3) + 1, height: file.readUIntLE(27, 3) + 1 };
  }
  if (chunk !== "VP8 ") throw new Error(`The test cannot read ${chunk}`);
  return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
}
