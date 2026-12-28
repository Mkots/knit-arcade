import { randomBytes } from "node:crypto";

import { settingsKind } from "@knit-arcade/api/administration";
import { createContentKinds } from "@knit-arcade/api/content";
import { previewCreatedSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createPng,
  type Environment,
  type Person,
  readMessage,
  readPublication,
  readPublications,
  readSaved,
  readUploaded,
  startEnvironment,
  upload,
} from "./cms-support.ts";
import { createCaller, readAudit } from "./platform-stand-ins.ts";

const WEB_ORIGIN = "https://knit-arcade.example";

let environment: Environment;
let mara: Person;

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: [
      settingsKind,
      ...createContentKinds({
        clock: () => new Date(),
        random: randomBytes,
        webOrigin: WEB_ORIGIN,
      }),
    ],
  });
  mara = await environment.signIn("Owner", "Mara");
});
afterAll(async () => environment[Symbol.asyncDispose]());

const readInForce = async (kind: string, id: string) => {
  const caller = createCaller(environment.platform.url, environment.proofs);
  const { body } = await caller.send("GET", `/internal/v1/content/${kind}?id=${id}`);
  return z.object({ entries: z.array(z.object({ document: z.json() })) }).parse(body).entries[0]
    ?.document;
};

const node = (type: string, children: object[], more: object = {}) => ({
  type,
  version: 1,
  direction: null,
  format: "",
  indent: 0,
  children,
  ...more,
});
const words = (text: string) => ({
  type: "text",
  version: 1,
  text,
  format: 0,
  detail: 0,
  mode: "normal",
  style: "",
});
const write = (...children: object[]) => ({ root: node("root", children) });
const paragraph = (text: string) => node("paragraph", [words(text)]);
const pictureBlock = (id: string) => ({
  type: "block",
  version: 2,
  format: "",
  fields: { id: randomBytes(12).toString("hex"), blockName: "", blockType: "picture", picture: id },
});

const preview = (person: Person, collection: string, id: string, version: number) =>
  person.write("POST", `/${collection}/${id}/preview`, { version });

let count = 0;
const describeDraft = (change: object = {}) => {
  count += 1;
  return {
    slug: `page-${count}`,
    title: "Help",
    description: "Accounts and stakes",
    blocks: write(paragraph("Welcome")),
    ...change,
  };
};

describe("a page", () => {
  it("shows a picture between its paragraphs, which cannot be deleted while players see it", async () => {
    const picture = readUploaded(await upload(mara, createPng(60, 40), { alt: "Wool" }));
    const blocks = write(paragraph("Before"), pictureBlock(picture.id), paragraph("After"));
    const { id } = readSaved(await mara.create("pages", describeDraft({ blocks })));
    expect(readPublication(await mara.publish("pages", id, 1))).toMatchObject({
      state: "accepted",
      reasons: [],
    });
    expect(await readInForce("page", id)).toMatchObject({
      blocks: {
        en: [
          { kind: "paragraph", content: [{ text: "Before" }] },
          { kind: "picture", picture: { path: picture.path, width: 60, alt: { en: "Wool" } } },
          { kind: "paragraph", content: [{ text: "After" }] },
        ],
      },
    });
    expect((await mara.write("DELETE", `/pictures/${picture.id}`)).status).toBe(409);
  });

  it("is refused with a picture without its text alternative, and with a link that is not encrypted", async () => {
    const picture = readUploaded(await upload(mara, createPng(60, 40)));
    const link = node("link", [words("here")], {
      version: 3,
      fields: { linkType: "custom", url: "http://example.com" },
    });
    const unnamed = describeDraft({ blocks: write(pictureBlock(picture.id)) });
    const { id } = readSaved(await mara.create("pages", unnamed));
    expect(readPublication(await mara.publish("pages", id, 1))).toMatchObject({
      state: "refused",
      reasons: [{ field: "blocks.en.0.picture.alt", code: "required" }],
    });

    const blocks = write(paragraph("One"), node("paragraph", [link]));
    readSaved(await mara.save("pages", id, { version: 1, blocks }));
    expect(readPublication(await mara.publish("pages", id, 2))).toMatchObject({
      state: "refused",
      reasons: [{ field: "blocks.en.1.content.0.href", code: "content_not_allowed" }],
    });
  });

  it("can be saved without a text, and then names what is missing", async () => {
    const { id } = readSaved(await mara.create("pages", {}));
    const { state, reasons } = readPublication(await mara.publish("pages", id, 1));
    expect(state).toBe("refused");
    expect(reasons?.map(({ field }) => field).toSorted()).toEqual([
      "blocks",
      "description",
      "slug",
      "title",
    ]);
  });
});

describe("a banner", () => {
  it("gets from an empty form to the players", async () => {
    const pictures = {
      phone: readUploaded(await upload(mara, createPng(800, 600), { decorative: true })),
      desktop: readUploaded(await upload(mara, createPng(1920, 640), { decorative: true })),
    };
    const { id } = readSaved(await mara.create("banners", { title: "Meteor weekend" }));
    const missing = readPublication(await mara.publish("banners", id, 1)).reasons ?? [];
    expect(missing.map(({ field }) => field)).toEqual(
      expect.arrayContaining(["text", "button", "pictures.phone", "target", "audience"]),
    );
    expect(missing.map(({ field }) => field)).not.toContain("levels");

    const values = {
      text: "One sky full of buttons.",
      button: "Play",
      pictures: { phone: pictures.phone.id, desktop: pictures.desktop.id },
      target: { kind: "place", place: "games" },
      audience: "players",
      levels: { from: 10, to: 20 },
      priority: 50,
    };
    readSaved(await mara.save("banners", id, { version: 1, ...values }));
    expect(readPublication(await mara.publish("banners", id, 2))).toMatchObject({
      state: "accepted",
      reasons: [],
    });
    expect(await readInForce("banner", id)).toMatchObject({
      title: { en: "Meteor weekend" },
      pictures: { phone: { path: pictures.phone.path }, desktop: { path: pictures.desktop.path } },
      target: { kind: "place", id: "games" },
      levels: { from: 10, to: 20 },
    });

    expect(readPublication(await mara.publish("banners", id, 2, "withdraw")).state).toBe(
      "accepted",
    );
    expect(await readInForce("banner", id)).toBeNull();
  });
});

describe("a preview", () => {
  it("of the saved version has an address, and changes nothing in force", async () => {
    const { id } = readSaved(await mara.create("pages", describeDraft()));
    const { status, body } = await preview(mara, "pages", id, 1);
    expect(status).toBe(200);
    const { url, expiresAt } = previewCreatedSchema.parse(body);
    expect(url).toMatch(/^https:\/\/knit-arcade\.example\/preview\/[\w-]{43}$/);
    expect(Date.parse(expiresAt)).toBeGreaterThan(Date.now());
    expect(await readInForce("page", id)).toBeUndefined();
    expect(await readPublications(mara, id)).toEqual([]);
    expect(await readAudit(environment.platform.database)).toContainEqual(
      expect.objectContaining({ action: "preview.create", target_id: id, result: "done" }),
    );
  });

  it("names what is wrong with the draft", async () => {
    const { id } = readSaved(await mara.create("pages", describeDraft({ title: "x".repeat(61) })));
    const refused = await preview(mara, "pages", id, 1);
    expect(refused.status).toBe(422);
    expect(readMessage(refused)).toContain("title.en: ");

    const picture = readUploaded(await upload(mara, createPng(60, 40)));
    const blocks = write(pictureBlock(picture.id));
    readSaved(await mara.save("pages", id, { version: 1, title: "Help", blocks }));
    const undescribed = await preview(mara, "pages", id, 2);
    expect(undescribed.status).toBe(422);
    expect(readMessage(undescribed)).toContain("blocks.en.0.picture.alt: ");
    expect(await preview(mara, "pages", id, 1)).toMatchObject({
      status: 409,
      body: { errors: [{ data: { latest: { version: 2, savedBy: expect.any(String) } } }] },
    });
    expect((await mara.write("POST", `/pages/${id}/preview`)).status).toBe(400);
  });

  it("needs the right to edit, a platform that answers, and a kind that visitors see as a page", async () => {
    const { id } = readSaved(await mara.create("pages", describeDraft()));
    const support = await environment.signIn("Support");
    expect((await preview(support, "pages", id, 1)).status).toBe(403);
    expect((await preview(mara, "settings", id, 1)).status).toBe(404);
    environment.line.set("silent");
    expect((await preview(mara, "pages", id, 1)).status).toBe(503);
    environment.line.set("open");
  });
});
