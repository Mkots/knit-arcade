import { randomUUID } from "node:crypto";

import {
  cmsErrorSchema,
  describedKindSchema,
  documentKindsSchema,
  draftSchema,
  type JsonValue,
  SETTINGS_ID,
} from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createPlatformKinds,
  itemIds,
  kinds,
  readExample,
  spareItemId,
  utcDay,
} from "./cms-examples.ts";
import {
  createPng,
  type Environment,
  type Person,
  readCmsAudit,
  readPublication,
  readPublications,
  readUploaded,
  startEnvironment,
  upload,
} from "./cms-support.ts";
import { describePage, describeTile } from "./content-support.ts";
import { createCaller, newId } from "./platform-stand-ins.ts";
import { describeItem } from "./shop-support.ts";

let environment: Environment;
let mara: Person;
let caller: ReturnType<typeof createCaller>;
let woolId: string;

beforeAll(async () => {
  environment = await startEnvironment({ platformKinds: createPlatformKinds() });
  mara = await environment.signIn("Owner", "Mara");
  caller = createCaller(environment.platform.url, environment.proofs);
  await Promise.all(
    [...itemIds, spareItemId].map((id) => caller.publish("item", id, 1, describeItem())),
  );
  woolId = readUploaded(await upload(mara, createPng(60, 40), { alt: "Wool" })).id;
});
afterAll(async () => environment[Symbol.asyncDispose]());

const recordSchema = z.record(z.string(), z.json());
interface Answer {
  readonly status: number;
  readonly body: unknown;
}

function readDraft({ status, body }: Answer) {
  if (status >= 300) throw new Error(`No draft: ${status} ${JSON.stringify(body)}`);
  return draftSchema.parse(body);
}
const create = async (slug: string, document: object, person = mara) =>
  person.write("POST", `/${slug}/draft`, { document });
const change = async (slug: string, id: string, version: number, document: object, person = mara) =>
  person.write("POST", `/${slug}/${id}/draft`, { version, document });
const read = async (slug: string, id: string) => readDraft(await mara.read(`/${slug}/${id}/draft`));

/** Status, places and codes of a refusal. */
function readRefusal({ status, body }: Answer) {
  if (status < 400) throw new Error(`Not refused: ${JSON.stringify(body)}`);
  const [error] = cmsErrorSchema.parse(body).errors;
  return [status, ...(error?.data?.reasons ?? []).map(({ field, code }) => `${field} ${code}`)];
}
const count = async (slug: string) =>
  z.object({ totalDocs: z.number() }).parse((await mara.read(`/${slug}?depth=0`)).body).totalDocs;

const pictureSchema = z.looseObject({
  path: z.string(),
  width: z.number(),
  height: z.number(),
  alt: z.object({ en: z.string() }).nullable(),
});

/** The same document with an upload of the same size in the place of each picture. */
async function uploadPictures(value: JsonValue): Promise<JsonValue> {
  if (typeof value !== "object" || value === null) return value;
  const { data: picture } = pictureSchema.safeParse(value);
  if (picture !== undefined) {
    const { width, height, alt } = picture;
    const text = alt === null ? { decorative: true } : { alt: alt.en };
    return { id: readUploaded(await upload(mara, createPng(width, height), text)).id };
  }
  if (Array.isArray(value)) return Promise.all(value.map(uploadPictures));
  const entries = Object.entries(value).map(async ([name, inner]) => [
    name,
    await uploadPictures(inner),
  ]);
  return recordSchema.parse(Object.fromEntries(await Promise.all(entries)));
}

const picture = (width: number, height: number) => ({
  ...describeTile("any").picture,
  width,
  height,
});
/** Pictures for the examples that have none. */
const morePictures: Readonly<Record<string, object>> = {
  settings: { sharePicture: picture(1200, 630) },
  achievements: { picture: picture(256, 256) },
  tournaments: { picture: picture(600, 400) },
};
const readDocument = async (slug: string) =>
  recordSchema.parse(
    await uploadPictures(z.json().parse({ ...readExample(slug).inForce, ...morePictures[slug] })),
  );

/** Whether nothing is left. Something that is on or off is off then. */
const isEmpty = (value: JsonValue): boolean =>
  value === null ||
  value === false ||
  (typeof value === "object" && Object.values(value).every(isEmpty));

const text = (...content: object[]) => ({
  blocks: { en: [{ kind: "paragraph", content }] },
});
const block = (...en: object[]) => ({ blocks: { en } });
const pageWith = (...en: object[]) => describePage("a", "A", { blocks: { en } });

describe("a draft as a document", () => {
  // [test:cms-cli/fr-006#1]
  it.each(kinds)(
    "of $slug is saved and read in the form of the platform, and can be published",
    async ({ slug }) => {
      const document = await readDocument(slug);
      expect(JSON.stringify(document)).not.toContain('"path"');
      const created = await create(slug, document);
      expect(created.status).toBe(201);
      const draft = readDraft(created);
      expect(draft).toMatchObject({ version: 1, savedBy: "Mara" });
      expect(draft.document).toEqual(document);
      expect(await read(slug, draft.id)).toEqual(draft);
      expect(await readPublications(mara, draft.id)).toEqual([]);
      expect(readPublication(await mara.publish(slug, draft.id, 1))).toMatchObject({
        state: "accepted",
        reasons: [],
      });

      // Without a field, nothing changes. With `null`, it is empty.
      const unchanged = readDraft(await change(slug, draft.id, 1, {}));
      expect(unchanged).toMatchObject({ version: 2, document });
      const nothing = Object.fromEntries(Object.keys(document).map((name) => [name, null]));
      const emptied = readDraft(await change(slug, draft.id, 2, nothing));
      expect(Object.keys(emptied.document).toSorted()).toEqual(Object.keys(document).toSorted());
      expect(emptied.document).toSatisfy(isEmpty);
      const again = readDraft(await change(slug, draft.id, 3, emptied.document));
      expect(again.document).toEqual(emptied.document);
      expect(readDraft(await change(slug, draft.id, 4, document)).document).toEqual(document);
    },
  );

  it("follows the rules of the panel for identifiers, versions, rights and the audit", async () => {
    const before = (await readCmsAudit(mara)).length;
    const { id } = readDraft(await create("items", { name: { en: "  Cap " } }));
    const theo = await environment.signIn("Owner", "Theo");
    const second = readDraft(await change("items", id, 1, { rarity: "rare" }, theo));
    expect(second).toMatchObject({ version: 2, savedBy: "Theo" });
    expect(second.document).toMatchObject({ name: { en: "Cap" }, rarity: "rare", picture: null });

    const late = await change("items", id, 1, { rarity: "epic" });
    expect(late.status).toBe(409);
    expect(cmsErrorSchema.parse(late.body).errors[0]?.data).toMatchObject({
      latest: { version: 2, savedAt: second.savedAt, savedBy: "Theo" },
      errors: [{ path: "version", message: expect.stringContaining("Theo saved version 2") }],
    });
    expect(await read("items", id)).toEqual(second);
    const added = (await readCmsAudit(mara)).slice(before);
    expect(added.filter(({ action }) => action === "document.save")).toMatchObject([
      { name: "Mara", targetId: id, details: { version: 1 } },
      { name: "Theo", targetId: id, details: { version: 2 } },
    ]);

    const support = await environment.signIn("Support");
    expect((await create("items", {}, support)).status).toBe(403);
    expect((await change("items", id, 2, {}, support)).status).toBe(403);
    expect((await support.read(`/items/${id}/draft`)).status).toBe(200);
    expect((await environment.send(`/items/${id}/draft`)).status).toBe(403);
    expect((await mara.read(`/items/${newId()}/draft`)).status).toBe(404);
    expect((await mara.read("/items/none/draft")).status).toBe(404);
    expect((await change("items", newId(), 1, {})).status).toBe(404);
    expect((await create("settings", {})).status).toBe(409);
    expect((await mara.read(`/settings/${SETTINGS_ID}/draft`)).status).toBe(200);
  });

  it("changes between an upload, a picture of the platform and none", async () => {
    const id = newId();
    const { picture: shipped } = describeItem();
    await caller.publish("item", id, 1, describeItem());
    await mara.write("POST", "/items/take-over");
    expect((await read("items", id)).document["picture"]).toEqual(shipped);
    const steps = [{ id: woolId }, shipped, null, shipped, { id: woolId }, null];
    let version = 1;
    for (const step of steps) {
      /* oxlint-disable-next-line eslint/no-await-in-loop -- each step is based on the one before */
      const draft = readDraft(await change("items", id, version, { picture: step }));
      expect(draft.document["picture"]).toEqual(step);
      ({ version } = draft);
    }
  });

  // [test:cms-cli/fr-006-text#1]
  it("names the pictures inside of a text by their uploads", async () => {
    const shipped = { ...describeTile("any").picture, alt: { en: "Wool" } };
    const blocks = [
      { kind: "heading", level: 2, content: [{ text: "Beads" }] },
      { kind: "picture", picture: { id: woolId } },
      { kind: "picture", picture: shipped },
      {
        kind: "paragraph",
        content: [
          { text: "See the " },
          { text: "games", bold: true, target: { kind: "place", id: "games" } },
          { text: "code", href: "https://github.com/Mkots/knit-arcade" },
        ],
      },
    ];
    const document = describePage("wool", "Wool", { blocks: { en: blocks } });
    const draft = readDraft(await create("pages", document));
    expect(draft.document).toEqual(document);

    const row = await environment.payload.findByID({
      overrideAccess: true,
      collection: "pages",
      id: draft.id,
      depth: 0,
    });
    expect(JSON.stringify(row)).toContain(`"picture":"${woolId}"`);

    const [heading, wool, , paragraph] = blocks;
    const reversed = { blocks: { en: [paragraph, wool, heading] } };
    expect(readDraft(await change("pages", draft.id, 1, reversed)).document).toMatchObject(
      reversed,
    );
    expect(readPublication(await mara.publish("pages", draft.id, 2)).state).toBe("accepted");
    const { body } = await mara.read(`/publications?where[documentId][equals]=${draft.id}`);
    expect(body).toMatchObject({
      docs: [
        {
          document: {
            blocks: { en: [{}, { picture: { width: 60, height: 40, alt: { en: "Wool" } } }, {}] },
          },
        },
      ],
    });
  });

  // [test:cms-cli/fr-006-unknown#1]
  it("is refused with the place of everything that does not fit, and nothing is saved", async () => {
    const nobody = randomUUID();
    const cases: readonly (readonly [string, object, ...string[]])[] = [
      [
        "items",
        { price: 5, name: { en: "A", de: "B" } },
        "name.de unknown_field",
        "price unknown_field",
      ],
      ["items", { name: "Cap" }, "name invalid_value"],
      [
        "items",
        { rarity: "unheard-of", saleStartsAt: "soon" },
        "rarity invalid_value",
        "saleStartsAt invalid_value",
      ],
      ["items", { name: { en: "a".repeat(40_001) } }, "name invalid_value"],
      ["items", { name: { en: "a\0b" } }, "name.en invalid_value"],
      ["items", { name: { en: "\ud83d" } }, "name.en invalid_value"],
      ["items", { saleStartsAt: "0000-01-01T00:00:00Z" }, "saleStartsAt invalid_value"],
      ["items", { saleStartsAt: "9999-12-31T23:59:59-14:00" }, "saleStartsAt invalid_value"],
      ["pages", text({ text: "a\0b" }), "blocks.en.0.content.0.text invalid_value"],
      ["items", { picture: woolId }, "picture invalid_value"],
      ["items", { picture: { id: woolId, alt: null } }, "picture.alt unknown_field"],
      ["items", { picture: { id: "wool" } }, "picture.id invalid_value"],
      ["items", { picture: { id: nobody } }, "picture invalid_value"],
      [
        "items",
        { picture: { path: "public/cms/a.webp", title: "A" } },
        "picture.title unknown_field",
      ],
      ["banners", { pictures: { tablet: null } }, "pictures.tablet unknown_field"],
      ["banners", { levels: { from: "1" } }, "levels.from invalid_value"],
      ["banners", { target: { kind: "place", id: "casino" } }, "target.id invalid_value"],
      ["games", { module: { identifier: "a" } }, "module.identifier unknown_field"],
      ["games", { screenshots: [null, { id: nobody }] }, "screenshots.1 invalid_value"],
      ["games", { inputs: ["touch", "voice"] }, "inputs.1 invalid_value"],
      ["calendars", { days: [{ day: 1, prize: 5 }] }, "days.0.prize unknown_field"],
      [
        "achievements",
        { period: { kind: "season", startsOn: "2027-01-01" } },
        "period.startsOn unknown_field",
      ],
      ["level-tracks", { items: [{ level: 7, itemId: "a" }] }, "items.0.level invalid_value"],
      [
        "level-tracks",
        {
          items: [
            { level: 5, itemId: "a" },
            { level: 5, itemId: "b" },
          ],
        },
        "items.1.level invalid_value",
      ],
      ["quest-templates", { enabled: "yes" }, "enabled invalid_value"],
      ["pages", text({ text: "a", color: "red" }), "blocks.en.0.content.0.color unknown_field"],
      [
        "pages",
        text({ text: "a", href: "https://a.test", target: { kind: "place", id: "shop" } }),
        "blocks.en.0.content.0.href invalid_value",
      ],
      ["pages", block({ kind: "quote" }), "blocks.en.0.kind invalid_value"],
      [
        "pages",
        block({ kind: "heading", level: 1, content: [] }),
        "blocks.en.0.level invalid_value",
      ],
      [
        "pages",
        block({ kind: "picture", picture: { id: nobody } }),
        "blocks.en.0.picture invalid_value",
      ],
      [
        "pages",
        block({ kind: "picture", picture: { id: woolId, alt: null } }),
        "blocks.en.0.picture.alt unknown_field",
      ],
    ];
    const audit = (await readCmsAudit(mara)).length;
    for (const [slug, document, ...reasons] of cases) {
      /* oxlint-disable eslint/no-await-in-loop -- a failure names one document */
      const before = await count(slug);
      expect(
        readRefusal(await create(slug, document)),
        JSON.stringify(document).slice(0, 200),
      ).toEqual([400, ...reasons]);
      expect(await count(slug)).toBe(before);
      /* oxlint-enable eslint/no-await-in-loop */
    }

    const draft = readDraft(await create("items", { name: { en: "Cap" } }));
    const refused = await change("items", draft.id, 1, { name: { en: "Hat" }, beads: 5 });
    expect(readRefusal(refused)).toEqual([400, "beads unknown_field"]);
    expect(await read("items", draft.id)).toEqual(draft);
    for (const body of [{}, { document: [] }, { document: {}, id: draft.id }])
      /* oxlint-disable-next-line eslint/no-await-in-loop -- a failure names one body */
      expect((await mara.write("POST", "/items/draft", body)).status).toBe(400);
    expect((await mara.write("POST", "/items/draft")).status).toBe(400);
    expect((await mara.write("POST", `/items/${draft.id}/draft`, { document: {} })).status).toBe(
      400,
    );
    expect(await readCmsAudit(mara)).toHaveLength(audit + 1);
  });

  it("keeps a moment, whatever zone it is written in", async () => {
    const { document } = readDraft(
      await create("tournaments", {
        startsAt: "2027-02-01T02:00:00+02:00",
        endsAt: utcDay(3).replace(".000Z", "Z"),
      }),
    );
    expect(document).toMatchObject({ startsAt: "2027-02-01T00:00:00.000Z", endsAt: utcDay(3) });
  });
});

const listKinds = async (person: Person) =>
  documentKindsSchema.parse((await person.read("/document-kinds")).body).kinds;
const describeKind = async (person: Person, name: string) =>
  describedKindSchema.parse((await person.read(`/document-kinds/${name}`)).body);

describe("the description of the kinds", () => {
  // [test:cms-cli/fr-007#1]
  it("lists every kind, and what the request may do with it", async () => {
    const all = await listKinds(mara);
    expect(all.map(({ name }) => name).toSorted()).toEqual(
      kinds.map(({ slug }) => slug).toSorted(),
    );
    expect(all.every(({ mayEdit, mayPublish }) => mayEdit && mayPublish)).toBe(true);
    const find = (name: string) => all.find((kind) => kind.name === name);
    expect(find("banners")).toEqual({
      name: "banners",
      kind: "banner",
      label: "Banners",
      title: "title",
      single: null,
      withdrawable: true,
      previewable: true,
      mayEdit: true,
      mayPublish: true,
    });
    expect(find("settings")).toMatchObject({
      title: null,
      single: SETTINGS_ID,
      withdrawable: false,
      previewable: false,
    });

    const role = { name: "Drafts", permissions: ["content.edit"] };
    expect((await mara.create("roles", role)).status).toBe(201);
    const noah = await environment.signIn("Drafts", "Noah");
    const limited = await listKinds(noah);
    const may = limited.filter(({ mayEdit }) => mayEdit).map(({ name }) => name);
    expect(may.toSorted()).toEqual(["banners", "pages", "promotions", "settings"]);
    expect(limited.some(({ mayPublish }) => mayPublish)).toBe(false);
    expect(await describeKind(noah, "banners")).toMatchObject({ mayEdit: true, mayPublish: false });
    expect((await environment.send("/document-kinds")).status).toBe(403);
    expect((await environment.send("/document-kinds/banners")).status).toBe(403);
    expect((await mara.read("/document-kinds/players")).status).toBe(404);
  });

  it.each(kinds)(
    "has a schema of $slug that fits its documents and no others",
    async ({ slug }) => {
      const { schema } = await describeKind(mara, slug);
      const { inForce } = readExample(slug);
      const document = recordSchema.parse(z.json().parse({ ...inForce, ...morePictures[slug] }));
      const parsed = z.fromJSONSchema(schema);
      expect(parsed.safeParse(document).error?.issues).toBeUndefined();
      expect(parsed.safeParse(await readDocument(slug)).error?.issues).toBeUndefined();
      expect(parsed.safeParse({ ...document, price: 5 }).success).toBe(false);
      for (const [name, value] of Object.entries(document)) {
        if (value === null) continue;
        expect(parsed.safeParse({ ...document, [name]: { wrong: true } }).success, name).toBe(
          false,
        );
      }
      const { properties } = z
        .object({ properties: z.record(z.string(), z.unknown()) })
        .parse(schema);
      expect(Object.keys(properties).toSorted()).toEqual(Object.keys(document).toSorted());
      for (const property of Object.values(properties))
        expect(property).toMatchObject({ description: expect.any(String) });
    },
  );

  it("names types, closed lists, limits and required values", async () => {
    const { schema: banner } = await describeKind(mara, "banners");
    expect(banner).toMatchObject({
      additionalProperties: false,
      required: expect.arrayContaining(["title", "pictures", "target", "audience", "priority"]),
      properties: {
        title: {
          description: "Title. At most 60 characters",
          properties: { en: { type: "string", minLength: 1, maxLength: 60 } },
          required: ["en"],
        },
        audience: { enum: ["guests", "players", "everybody"] },
        priority: { type: "integer", minimum: 0, maximum: 100 },
        pictures: {
          properties: {
            phone: {
              description: "For phones, 4:3 and at least 800 pixels wide",
              anyOf: [
                { properties: { id: { format: "uuid" } }, required: ["id"] },
                { properties: { path: {} } },
              ],
            },
          },
        },
      },
    });
    expect(banner["required"]).not.toContain("startsAt");
    const { schema: page } = await describeKind(mara, "pages");
    const parsed = z.fromJSONSchema(page);
    expect(parsed.safeParse(pageWith({ kind: "picture", picture: { id: woolId } })).success).toBe(
      true,
    );
    expect(parsed.safeParse(pageWith({ kind: "quote", content: [] })).success).toBe(false);
  });
});
