import { settingsKind } from "@knit-arcade/api/administration";
import { SETTINGS_ID } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createPng,
  type Environment,
  thingKind,
  type Person,
  readMessage,
  readPublication,
  readSaved,
  readUploaded,
  startEnvironment,
  upload,
} from "./cms-support.ts";
import { createCaller, createThingKind, createThings } from "./platform-stand-ins.ts";

const countSchema = z.object({ totalDocs: z.number() });
const storedSchema = z.object({ path: z.string(), bytes: z.number() });
const publishedSchema = z.object({
  entries: z.tuple([
    z.object({
      document: z.object({
        sharePicture: storedSchema.loose().extend({ small: storedSchema.loose() }),
      }),
    }),
  ]),
});

let environment: Environment;
let mara: Person;
let settingsVersion = 0;

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: [settingsKind, createThingKind()],
    cmsKinds: [thingKind],
  });
  await createThings(environment.platform.database);
  mara = await environment.signIn("Owner", "Mara");
  settingsVersion = readSaved(await mara.create("settings", {})).version;
});
afterAll(async () => environment[Symbol.asyncDispose]());

const countPictures = async () =>
  countSchema.parse((await mara.read("/pictures?limit=1&depth=0")).body).totalDocs;
const publishSettings = async (values: object) => {
  const saved = await mara.save("settings", SETTINGS_ID, { version: settingsVersion, ...values });
  settingsVersion = readSaved(saved).version;
  return readPublication(await mara.publish("settings", SETTINGS_ID, settingsVersion));
};
const createItem = async (picture: string) =>
  readSaved(await mara.create("things", { name: "Hat", rarity: "rare", picture })).id;
describe("a picture", () => {
  // [test:content-management/fr-019#1]
  it("is stored under a name that nobody can guess, and needs its text before a publication", async () => {
    const file = createPng(1200, 630);
    const editor = await environment.signIn("Editor");
    const picture = readUploaded(await upload(editor, file, { name: "autumn.png" }));
    expect(picture.path).toMatch(/^public\/cms\/[\da-f-]{36}\/[\da-f]{32}\.png$/);

    expect(await environment.storage.readSize(picture.path)).toBe(file.length);

    const refused = await publishSettings({ sharePicture: picture.id });
    expect(refused.state).toBe("refused");
    expect(refused.reasons).toMatchObject([{ field: "sharePicture.alt", code: "required" }]);

    await mara.save("pictures", picture.id, { alt: "A knitted fox" });
    expect((await publishSettings({})).state).toBe("accepted");
    const caller = createCaller(environment.platform.url, environment.proofs);
    const { body } = await caller.send("GET", "/internal/v1/definitions/settings");
    expect(body).toMatchObject({
      entries: [
        {
          document: {
            sharePicture: {
              path: picture.path,
              width: 1200,
              height: 630,
              type: "image/png",
              bytes: file.length,
              alt: { en: "A knitted fox" },
            },
          },
        },
      ],
    });
  });

  // [test:content-management/fr-022#1]
  it("comes with a lighter version for small screens, which a document names too", async () => {
    const file = createPng(1200, 630, 100_000);
    const picture = readUploaded(await upload(mara, file, { decorative: true }));
    expect((await publishSettings({ sharePicture: picture.id })).state).toBe("accepted");
    const caller = createCaller(environment.platform.url, environment.proofs);
    const { body } = await caller.send("GET", "/internal/v1/definitions/settings");
    const { sharePicture } = publishedSchema.parse(body).entries[0].document;
    expect(sharePicture).toMatchObject({ path: picture.path, width: 1200, bytes: file.length });
    const { small } = sharePicture;
    expect(small).toMatchObject({ width: 640, height: 336, type: "image/webp" });
    expect(small.path).toMatch(/^public\/cms\/[\w/-]+\.webp$/);
    expect(small.bytes).toBeLessThan(file.length);
    expect(await environment.storage.readSize(small.path)).toBe(small.bytes);

    expect((await publishSettings({ sharePicture: null })).state).toBe("accepted");
    expect((await mara.write("DELETE", `/pictures/${picture.id}`)).status).toBe(200);
    expect(await environment.storage.readSize(small.path)).toBeUndefined();
  });

  // [test:content-management/fr-022-narrow#1]
  it("has no other version when it is narrow already", async () => {
    const uploaded = await upload(mara, createPng(639, 639, 50_000), { decorative: true });
    expect(uploaded.body).toMatchObject({ doc: { variants: { small: { filename: null } } } });
  });

  // [test:content-management/fr-022-damaged#1]
  it("is refused when it is damaged behind its header", async () => {
    const before = await countPictures();
    const refused = await upload(mara, createPng(1200, 630).subarray(0, 60));
    expect(refused.status).toBe(400);
    expect(await countPictures()).toBe(before);
  });

  it("can be decoration instead", async () => {
    const picture = readUploaded(await upload(mara, createPng(8, 8), { decorative: true }));
    const id = await createItem(picture.id);
    expect(readPublication(await mara.publish("things", id, 1)).state).toBe("accepted");
  });

  // [test:content-management/fr-019-content#1]
  it("is not a text file with the name and type of one", async () => {
    const before = await countPictures();
    const refused = await upload(mara, Buffer.from("This is no picture, whatever its name says"));
    expect(refused.status).toBe(400);
    expect(readMessage(refused)).toBe("The file is no JPEG, PNG, WebP or AVIF picture");
    expect(await countPictures()).toBe(before);
  });

  it("gets its type from the content and not from the browser", async () => {
    const options = { name: "photo.jpg", type: "image/jpeg" };
    const uploaded = await upload(mara, createPng(3, 3), options);
    expect(uploaded.body).toMatchObject({ doc: { mimeType: "image/png" } });
    expect(readUploaded(uploaded).path).toMatch(/\.png$/);
  });

  it("has at most 5 MB and 4096 pixels on each side", async () => {
    const largest = readUploaded(await upload(mara, createPng(4096, 4096, 5_000_000)));
    expect(await environment.storage.readSize(largest.path)).toBe(5_000_000);
    for (const [file, status, message] of [
      [createPng(8, 8, 5_000_001), 413, "A picture has at most 5 MB"],
      [createPng(4097, 8), 400, "A picture has at most 4096 pixels on each side"],
      [createPng(8, 4097), 400, "A picture has at most 4096 pixels on each side"],
    ] as const) {
      const refused = await upload(mara, file);
      expect(refused.status).toBe(status);
      expect(readMessage(refused)).toBe(message);
    }
  });

  it("never changes its file, and nobody without the right adds or removes one", async () => {
    const picture = readUploaded(await upload(mara, createPng(8, 8)));
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(createPng(9, 9))], { type: "image/png" }), "b.png");
    form.set("_payload", "{}");
    expect((await mara.write("PATCH", `/pictures/${picture.id}`, form)).status).toBe(400);

    const facts = { width: 1, height: 1, filesize: 1, mimeType: "image/webp", prefix: "other" };
    const before = await mara.read(`/pictures/${picture.id}`);
    const changed = await mara.write("PATCH", `/pictures/${picture.id}`, {
      ...facts,
      alt: "A cap",
    });
    expect(changed.status).toBe(200);
    expect((await mara.read(`/pictures/${picture.id}`)).body).toEqual({
      ...Object(before.body),
      alt: "A cap",
      updatedAt: expect.any(String),
    });

    const support = await environment.signIn("Support");
    expect((await upload(support, createPng(8, 8))).status).toBe(403);
    expect((await support.write("DELETE", `/pictures/${picture.id}`)).status).toBe(403);
    expect((await environment.send(`/pictures/${picture.id}`)).status).toBe(403);
    expect(await environment.storage.readSize(picture.path)).toBeGreaterThan(0);
  });

  // [test:content-management/fr-019-used#1]
  it("stays while a version in force uses it, and can be deleted afterwards", async () => {
    const values = { sharePicture: null, contactEmail: null };
    const picture = readUploaded(await upload(mara, createPng(1200, 630), { alt: "Yarn" }));
    await publishSettings({ sharePicture: picture.id });
    const remove = () => mara.write("DELETE", `/pictures/${picture.id}`);

    // A draft without it, and a refused version, change nothing for players.
    expect((await publishSettings({ ...values, contactEmail: "wrong" })).state).toBe("refused");
    const refused = await remove();
    expect(refused.status).toBe(409);
    expect(readMessage(refused)).toBe(`Players see this picture in: settings ${SETTINGS_ID}`);
    expect(await environment.storage.readSize(picture.path)).toBeGreaterThan(0);

    expect((await publishSettings(values)).state).toBe("accepted");
    expect((await remove()).status).toBe(200);
    expect(await environment.storage.readSize(picture.path)).toBe(undefined);
  });

  it("stays while a publication with it has no answer", async () => {
    const picture = readUploaded(await upload(mara, createPng(8, 8), { alt: "Yarn" }));
    const id = await createItem(picture.id);
    environment.line.set("silent");
    await mara.publish("things", id, 1);
    environment.line.set("open");
    expect((await mara.write("DELETE", `/pictures/${picture.id}`)).status).toBe(409);
  });

  // [test:content-management/fr-019-withdrawn#1]
  it("stays after its achievement was withdrawn, because owners still see it", async () => {
    const [last, earlier] = [
      readUploaded(await upload(mara, createPng(8, 8), { alt: "New" })),
      readUploaded(await upload(mara, createPng(8, 8), { alt: "Old" })),
    ];
    const id = await createItem(earlier.id);
    await mara.publish("things", id, 1);
    await mara.save("things", id, { version: 1, picture: last.id });
    await mara.publish("things", id, 2);
    const withdrawn = readPublication(await mara.publish("things", id, 2, "withdraw"));
    expect(withdrawn).toMatchObject({ state: "accepted", operation: "withdraw" });

    const refused = await mara.write("DELETE", `/pictures/${last.id}`);
    expect(refused.status).toBe(409);
    expect(readMessage(refused)).toBe(`Players see this picture in: achievement ${id}`);
    expect((await mara.write("DELETE", `/pictures/${earlier.id}`)).status).toBe(200);
  });

  it("gets another version of its document when its text changes after the publication", async () => {
    const picture = readUploaded(await upload(mara, createPng(8, 8), { alt: "Yarm" }));
    const id = await createItem(picture.id);
    await mara.publish("things", id, 1);
    await mara.save("pictures", picture.id, { alt: "Yarn" });
    const published = readPublication(await mara.publish("things", id, 1));
    expect(published).toMatchObject({ state: "accepted", version: 2 });
  });
});
