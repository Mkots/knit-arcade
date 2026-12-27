import { errorEnvelopeSchema, reasonSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { createCaller, createProofs, newId, startPlatform } from "./platform-stand-ins.ts";
import { describeItem, shippedId, startShop, type TestShop } from "./shop-support.ts";

let shop: TestShop;
let receiver: Awaited<ReturnType<typeof startPlatform>>;
let caller: ReturnType<typeof createCaller>;
beforeAll(async () => {
  shop = await startShop();
  const { clock } = shop;
  const proofs = createProofs(clock);
  receiver = await startPlatform({ databaseUrl: shop.url, kinds: [shop.kind], proofs, clock });
  caller = createCaller(receiver.url, proofs);
});
afterAll(async () => {
  await receiver[Symbol.asyncDispose]();
  await shop[Symbol.asyncDispose]();
});

const refusalSchema = z.object({ reasons: z.array(reasonSchema) });

/** Sends a version as the CMS does, and describes the answer. */
async function publish(id: string, version: number, document: unknown): Promise<string[]> {
  const { status, body } = await caller.publish("item", id, version, document);
  if (status === 200) return ["accepted"];
  const { code, details } = errorEnvelopeSchema.parse(body).error;
  const { data } = refusalSchema.safeParse(details);
  return [code, ...(data?.reasons ?? []).map((reason) => `${reason.field} ${reason.code}`)];
}

const readName = async (id: string): Promise<string | undefined> =>
  (await shop.readShop()).items.find((item) => item.id === id)?.name;

const shippedDocument = (number: number): object => {
  const found = shop.kind.shipped?.find(({ id }) => id === shippedId(number));
  return Object(found?.document);
};

// [test:shop/fr-012-withdraw#1]
describe("An item of the starter set", () => {
  it("cannot be withdrawn, and everybody still owns it", async () => {
    expect(await publish(shippedId(4), 2, null)).toEqual([
      "definition_refused",
      " withdrawal_not_possible",
    ]);
    const player = await shop.createPlayer();
    const collection = await shop.readCollection(player);
    expect(collection.map(({ id }) => id)).toContain(shippedId(4));
  });

  it("gets another text and keeps its picture, which no other item can take", async () => {
    const document = { ...shippedDocument(2), name: { en: "Night Owl" } };
    expect(await publish(shippedId(2), 2, document)).toEqual(["accepted"]);
    const player = await shop.createPlayer();
    const owl = (await shop.readCollection(player)).find(({ id }) => id === shippedId(2));
    expect(owl).toMatchObject({ name: "Night Owl", source: "starter" });
    expect(owl?.picture.url).toContain("/items/woolly-owl.webp");

    const taken = { ...document, origin: "level" };
    expect(await publish(newId(), 1, taken)).toEqual([
      "definition_refused",
      "picture.path invalid",
    ]);
    expect(await publish(shippedId(3), 2, document)).toEqual([
      "definition_refused",
      "picture.path invalid",
    ]);
  });
});

// [test:shop/fr-014-version#1]
it("refuses the version in force with another text, and names its number", async () => {
  const id = newId();
  expect(await publish(id, 3, describeItem())).toEqual(["accepted"]);
  const changed = { ...describeItem(), name: { en: "Purse Otter" } };
  for (const version of [3, 2]) {
    const { status, body } = await caller.publish("item", id, version, changed);
    expect(status).toBe(409);
    expect(errorEnvelopeSchema.parse(body).error.details).toMatchObject({ currentVersion: 3 });
  }
  expect(await readName(id)).toBe("Pocket Otter");
  expect(await publish(id, 4, changed)).toEqual(["accepted"]);
  expect(await readName(id)).toBe("Purse Otter");
});

it("accepts the example of the contract, sells it, and withdraws it", async () => {
  const id = newId();
  const example = {
    type: "avatar",
    rarity: "common",
    origin: "shop",
    name: { en: "Pocket Otter" },
    description: { en: "Keeps a spare button." },
    picture: {
      path: "public/cms/pocket-otter.webp",
      width: 512,
      height: 512,
      type: "image/webp",
      bytes: 48_213,
      alt: { en: "A knitted otter with a pocket" },
    },
    saleStartsAt: "2027-01-01T00:00:00.000Z",
    saleEndsAt: "2027-02-01T00:00:00.000Z",
  };
  expect(await publish(id, 1, example)).toEqual(["accepted"]);
  const player = await shop.createPlayerWithStitches(3000);
  expect((await shop.buy(player, id)).status).toBe(201);
  // The refused example of the contract.
  expect((await publish(id, 2, { ...example, rarity: "rare", price: 5000 })).toSorted()).toEqual([
    "definition_refused",
    "price unknown_field",
    "rarity not_changeable",
  ]);
  expect(await publish(id, 2, null)).toEqual(["accepted"]);
  expect(await readName(id)).toBeUndefined();
  expect((await shop.readCollection(player))[0]).toMatchObject({ id, name: "Pocket Otter" });
});
