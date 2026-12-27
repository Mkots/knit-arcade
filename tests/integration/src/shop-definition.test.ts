import { randomUUID } from "node:crypto";

import type { ItemDocument } from "@knit-arcade/contracts";
import type { JsonValue } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describeItem, shippedId, startShop, type TestShop } from "./shop-support.ts";

let platform: TestShop;
beforeAll(async () => {
  platform = await startShop();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** Gives a document to the module as an administrator, and returns the reasons as field and code. */
async function apply(
  document: JsonValue,
  { id = randomUUID(), version = 1 }: { readonly id?: string; readonly version?: number } = {},
): Promise<string[]> {
  const { kind } = platform;
  const parsed = kind.schema.parse(document);
  const actor = { administratorId: randomUUID(), name: "Mara" };
  const applied = await platform.run((tx) =>
    kind.applyDefinition(tx, { kind: "item", id, version, document: parsed, actor }),
  );
  return applied.status === "accepted"
    ? ["accepted"]
    : applied.reasons.map(({ field, code }) => `${field} ${code}`);
}

const picture = (change: object) => ({ picture: { ...describeItem().picture, ...change } });
const countItems = async (): Promise<number> =>
  (await platform.database.selectFrom("platform.item").select("id").execute()).length;

// [test:shop/fr-001#1]
describe("A published item", () => {
  it("has its texts, its picture, a type, a rarity and an origin", async () => {
    const id = randomUUID();
    const document = describeItem({ saleEndsAt: "2027-02-01T00:00:00.000Z" });
    expect(await apply(document, { id })).toEqual(["accepted"]);
    const row = await platform.database
      .selectFrom("platform.item")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(row).toEqual({
      id,
      type: "avatar",
      rarity: "common",
      origin: "shop",
      is_default: false,
      state: "published",
      name: document.name,
      description: document.description,
      picture: document.picture,
      sale_starts_at: new Date("2027-01-01T00:00:00.000Z"),
      sale_ends_at: new Date("2027-02-01T00:00:00.000Z"),
      accepted_at: platform.clock(),
    });
  });

  it("is refused without any one of its parts, and with a part that would change a game", async () => {
    const complete = describeItem();
    for (const field of ["type", "rarity", "origin", "name", "description", "picture"] as const) {
      const { [field]: _, ...rest } = complete;
      expect(await apply(rest), field).toEqual([`${field} required`]);
    }
    for (const field of ["price", "bonus", "seasonId"]) {
      expect(await apply({ ...complete, [field]: 1 }), field).toEqual([`${field} unknown_field`]);
    }
  });
});

// [test:shop/fr-014#1]
describe("A definition of an item is refused", () => {
  it.each<[string, JsonValue, string[]]>([
    [
      "with several mistakes, and names all of them",
      {
        ...describeItem(),
        rarity: "golden",
        name: { en: "" },
        ...picture({ width: 200, height: 200, alt: null }),
        saleEndsAt: "2026-12-31T00:00:00.000Z",
        price: 1,
      },
      [
        "name.en too_short",
        "picture.alt required",
        "picture.width out_of_range",
        "price unknown_field",
        "rarity not_in_list",
        "saleEndsAt out_of_range",
      ],
    ],
    [
      "with an end that is the start",
      { ...describeItem(), saleEndsAt: "2027-01-01T00:00:00.000Z" },
      ["saleEndsAt out_of_range"],
    ],
    [
      "without a start of its sale",
      { ...describeItem(), saleStartsAt: null },
      ["saleStartsAt required"],
    ],
    [
      "with a sale for the reward of a level",
      { ...describeItem(), origin: "level", saleEndsAt: "2027-02-01T00:00:00.000Z" },
      ["saleEndsAt invalid", "saleStartsAt invalid"],
    ],
    [
      "as a new item of the starter set",
      { ...describeItem(), origin: "starter", saleStartsAt: null },
      ["origin not_in_list"],
    ],
    [
      "with an avatar that is too small",
      { ...describeItem(), ...picture({ width: 255, height: 255 }) },
      ["picture.width out_of_range"],
    ],
    [
      "with a frame that is no square",
      { ...describeItem(), type: "frame", ...picture({ width: 512, height: 511 }) },
      ["picture.height out_of_range"],
    ],
    [
      "with a background that is too small",
      { ...describeItem(), type: "background", ...picture({ width: 1197, height: 399 }) },
      ["picture.width out_of_range"],
    ],
    [
      "with a background of another proportion",
      { ...describeItem(), type: "background", ...picture({ width: 1200, height: 401 }) },
      ["picture.height out_of_range"],
    ],
    [
      "with a picture from another server",
      { ...describeItem(), ...picture({ path: "https://elsewhere.example/otter.webp" }) },
      ["picture.path invalid"],
    ],
    [
      "with the picture of an item of the platform",
      { ...describeItem(), ...picture({ path: "items/button-fox.webp" }) },
      ["picture.path invalid"],
    ],
  ])("%s", async (_name, document, reasons) => {
    const before = await countItems();
    expect((await apply(document)).toSorted()).toEqual(reasons);
    expect(await countItems()).toBe(before);
  });

  it("if it changes what players paid for, together with every other reason", async () => {
    const id = randomUUID();
    await apply(describeItem(), { id });
    const change = { type: "frame", rarity: "epic", origin: "level", price: 1 };
    const document = { ...describeItem(), ...change, saleStartsAt: null };
    expect((await apply(document, { id, version: 2 })).toSorted()).toEqual([
      "origin not_changeable",
      "price unknown_field",
      "rarity not_changeable",
      "type not_changeable",
    ]);
    const { items } = await platform.readShop();
    expect(items.find((item) => item.id === id)).toMatchObject({ type: "avatar", price: 1500 });
  });
});

it("accepts the smallest pictures of each type", async () => {
  const square = picture({ width: 256, height: 256 });
  const wide = picture({ width: 1200, height: 400 });
  expect(await apply({ ...describeItem(), ...square })).toEqual(["accepted"]);
  expect(await apply({ ...describeItem(), type: "frame", ...square })).toEqual(["accepted"]);
  expect(await apply({ ...describeItem(), type: "background", ...wide })).toEqual(["accepted"]);
});

it("publishes a withdrawn item again, and only withdraws what was accepted", async () => {
  const id = await platform.addItem();
  const isForSale = async () => (await platform.readShop()).items.some((item) => item.id === id);
  expect(await platform.publish(id, 2, null)).toMatchObject({ status: "accepted" });
  expect(await isForSale()).toBe(false);
  expect(await platform.publish(id, 3, describeItem())).toMatchObject({ status: "accepted" });
  expect(await isForSale()).toBe(true);
  expect(await platform.publish(randomUUID(), 1, null)).toMatchObject({
    status: "refused",
    reasons: [{ field: "", code: "unknown_reference" }],
  });
});

it("keeps the default of a type when the text of a shipped item changes", async () => {
  const [shipped] = platform.kind.shipped ?? [];
  const document: ItemDocument = Object(shipped?.document);
  const change = { ...document, name: { en: "Button Vixen" } };
  expect(await platform.publish(shippedId(1), 2, change)).toMatchObject({ status: "accepted" });
  const player = await platform.createPlayer();
  const [first] = await platform.readCollection(player);
  expect(first).toMatchObject({ id: shippedId(1), name: "Button Vixen" });
});
