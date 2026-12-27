import { settingsKind } from "@knit-arcade/api/administration";
import { documentKinds } from "@knit-arcade/cms";
import { SETTINGS_ID } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createPng,
  type Environment,
  itemKind,
  type Person,
  readPublication,
  readPublications,
  readSaved,
  readUploaded,
  startEnvironment,
  upload,
} from "./cms-support.ts";
import {
  createCaller,
  createThingKind,
  createThings,
  newId,
  readError,
} from "./platform-stand-ins.ts";

const takenOverSchema = z.object({ takenOver: z.number() });
const entriesSchema = z.object({
  entries: z.array(z.object({ id: z.string(), version: z.number(), document: z.json() })),
});

const shippedPicture = {
  path: "items/cap.png",
  width: 64,
  height: 64,
  type: "image/png",
  bytes: 900,
  alt: { en: "A cap" },
};
const shippedId = newId();

/** For each kind that the CMS offers: values that can be published, and other ones. */
const examples: Readonly<Record<string, { readonly first: object; readonly second: object }>> = {
  settings: { first: { contactEmail: "help@knit-arcade.test" }, second: { notice: "Hello" } },
  items: { first: { name: "Hat", rarity: "common" }, second: { name: "Tall hat" } },
};

let environment: Environment;
let mara: Person;
let caller: ReturnType<typeof createCaller>;

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: [settingsKind, createThingKind()],
    cmsKinds: [itemKind],
  });
  await createThings(environment.platform.database);
  mara = await environment.signIn("Owner", "Mara");
  caller = createCaller(environment.platform.url, environment.proofs);
});
afterAll(async () => environment[Symbol.asyncDispose]());

const readInForce = async (kind: string, id: string) => {
  const { body } = await caller.send("GET", `/internal/v1/definitions/${kind}?id=${id}`);
  return entriesSchema.parse(body).entries[0];
};
const takeOver = async (collection: string) =>
  takenOverSchema.parse((await mara.write("POST", `/${collection}/take-over`)).body).takenOver;

describe("the kinds of documents", () => {
  // [test:content-management/fr-012#1]
  it.each([...documentKinds, itemKind])(
    "of $slug can be taken over, edited and published",
    async ({ kind, slug, onlyId }) => {
      const { first, second } = examples[slug] ?? { first: {}, second: {} };
      expect(first).not.toEqual({});
      const inForce =
        kind === "settings"
          ? { contactEmail: null, sharePicture: null, notice: { en: "From before" } }
          : { name: "From before", rarity: "rare" };
      const id = onlyId ?? newId();
      expect((await caller.publish(kind, id, 4, inForce)).status).toBe(200);
      expect(await takeOver(slug)).toBe(1);
      expect(await takeOver(slug)).toBe(0);
      expect((await mara.read(`/${slug}/${id}?depth=0`)).body).toMatchObject({ version: 4 });
      expect(await readPublications(mara, id)).toMatchObject([{ state: "accepted", version: 4 }]);

      const saved = readSaved(await mara.save(slug, id, { version: 4, ...first }));
      expect(saved.version).toBe(5);
      expect(readPublication(await mara.publish(slug, id, 5)).state).toBe("accepted");
      readSaved(await mara.save(slug, id, { version: 5, ...second }));
      expect(readPublication(await mara.publish(slug, id, 6)).state).toBe("accepted");
      expect(await readInForce(kind, id)).toMatchObject({ version: 6 });
    },
  );

  it("can be duplicated into a new draft, unless there is exactly one", async () => {
    const { id } = readSaved(await mara.create("items", { name: "Hat", rarity: "rare" }));
    await mara.save("items", id, { version: 1, name: "Tall hat" });
    const copy = await mara.write("POST", `/items/${id}/duplicate?depth=0`, {});
    const duplicate = readSaved(copy);
    expect(duplicate.version).toBe(1);
    expect(duplicate.id).not.toBe(id);
    expect(copy.body).toMatchObject({ doc: { name: "Tall hat", rarity: "rare" } });
    expect(readPublication(await mara.publish("items", duplicate.id, 1)).state).toBe("accepted");

    const other = await mara.write("POST", `/settings/${SETTINGS_ID}/duplicate`, {});
    expect(other.status).toBeGreaterThanOrEqual(400);
  });

  // [test:content-management/fr-012-shipped#1]
  it("keep the picture of a shipped item until another one is chosen", async () => {
    const document = { name: "Cap", rarity: "common", picture: shippedPicture };
    await caller.publish("item", shippedId, 1, document);
    expect(await takeOver("items")).toBe(1);

    readSaved(await mara.save("items", shippedId, { version: 1, name: "Warm cap" }));
    expect(readPublication(await mara.publish("items", shippedId, 2)).state).toBe("accepted");
    expect(await readInForce("item", shippedId)).toMatchObject({
      version: 2,
      document: { name: "Warm cap", rarity: "common", picture: shippedPicture },
    });

    // A copy is another item, to which this picture does not belong.
    const copy = readSaved(await mara.write("POST", `/items/${shippedId}/duplicate?depth=0`, {}));
    await mara.publish("items", copy.id, 1);
    expect(await readInForce("item", copy.id)).toMatchObject({ document: { picture: null } });

    const own = readUploaded(await upload(mara, createPng(8, 8), { alt: "Mine" }));
    readSaved(await mara.save("items", shippedId, { version: 2, picture: own.id }));
    await mara.publish("items", shippedId, 3);
    expect(await readInForce("item", shippedId)).toMatchObject({
      document: { picture: { path: own.path } },
    });
  });

  it("are not overwritten by what is in force", async () => {
    const { id } = readSaved(await mara.create("items", { name: "Draft", rarity: "rare" }));
    await caller.publish("item", id, 9, { name: "In force", rarity: "rare" });
    const withdrawn = newId();
    await caller.publish("item", withdrawn, 1, { name: "Gone", rarity: "rare" });
    await caller.publish("item", withdrawn, 2, null);
    expect(await takeOver("items")).toBe(0);
    expect((await mara.read(`/items/${id}`)).body).toMatchObject({ version: 1, name: "Draft" });
    expect((await mara.read(`/items/${withdrawn}`)).status).toBe(404);
  });

  it("are all taken over, however many there are", async () => {
    const ids = Array.from({ length: 60 }, newId);
    await Promise.all(
      ids.map((id, index) =>
        caller.publish("item", id, 1, { name: `Shipped ${index}`, rarity: "rare" }),
      ),
    );
    expect(await takeOver("items")).toBe(60);
  });

  it("are only taken over with the right to edit, and while the platform answers", async () => {
    const support = await environment.signIn("Support");
    expect((await support.write("POST", "/items/take-over")).status).toBe(403);
    expect((await environment.send("/items/take-over", { method: "POST" })).status).toBe(403);
    environment.line.set("silent");
    expect((await mara.write("POST", "/items/take-over")).status).toBe(503);
    environment.line.set("open");
  });

  // [test:content-management/fr-013#1]
  it.each([...documentKinds, itemKind])(
    "of $slug are refused by the platform with an amount of the economy",
    async ({ kind, onlyId }) => {
      const id = onlyId ?? newId();
      const valid = kind === "settings" ? {} : { name: "Hat", rarity: "common" };
      const before = await readInForce(kind, id);
      for (const amount of ["price", "beads", "multiplier", "limit"]) {
        const refused = await caller.publish(kind, id, 50, { ...valid, [amount]: 500 });
        expect(refused.status).toBe(422);
        expect(readError(refused.body).details).toMatchObject({
          reasons: [{ field: amount, code: "unknown_field" }],
        });
      }
      expect(await readInForce(kind, id)).toEqual(before);
    },
  );

  it("refuse a value outside of a closed list, and nothing that the form does not have", async () => {
    const outside = { name: "Hat", rarity: "legendary" };
    const refused = await caller.publish("item", newId(), 1, outside);
    expect(readError(refused.body).details).toMatchObject({
      reasons: [{ field: "rarity", code: "not_in_list" }],
    });
    expect((await mara.create("items", outside)).status).toBe(400);
    const created = readSaved(
      await mara.create("items", { name: "Hat", rarity: "rare", price: 5 }),
    );
    expect(readPublication(await mara.publish("items", created.id, 1)).state).toBe("accepted");
    expect((await readInForce("item", created.id))?.document).not.toHaveProperty("price");
  });

  it("can be empty in the settings", async () => {
    const { body } = await mara.read(`/settings/${SETTINGS_ID}?depth=0`);
    const { version } = z.object({ version: z.number() }).parse(body);
    const empty = { contactEmail: "", notice: "  ", sharePicture: null, sharePictureKept: null };
    readSaved(await mara.save("settings", SETTINGS_ID, { version, ...empty }));
    const published = await mara.publish("settings", SETTINGS_ID, version + 1);
    expect(readPublication(published).state).toBe("accepted");
    expect((await readInForce("settings", SETTINGS_ID))?.document).toEqual({
      contactEmail: null,
      notice: null,
      sharePicture: null,
    });
  });
});
