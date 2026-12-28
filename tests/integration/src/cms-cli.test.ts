import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";

import { run } from "@knit-arcade/cms-cli";
import { issuedTokenSchema, type JsonValue, TOKEN_PERMISSIONS } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { createPlatformKinds } from "./cms-examples.ts";
import {
  createPng,
  type Environment,
  ORIGIN,
  type Person,
  startEnvironment,
} from "./cms-support.ts";
import { describeBanner } from "./content-support.ts";
import { createCaller } from "./platform-stand-ins.ts";

let environment: Environment;
let mara: Person;
let directory: string;
let token: string;

beforeAll(async () => {
  environment = await startEnvironment({ platformKinds: createPlatformKinds() });
  mara = await environment.signIn("Owner", "Mara");
  directory = await mkdtemp(join(tmpdir(), "knit-cms-"));
  token = await issue(TOKEN_PERMISSIONS);
});
afterAll(async () => {
  await environment[Symbol.asyncDispose]();
  await rm(directory, { recursive: true });
});

async function issue(permissions: readonly string[]): Promise<string> {
  const body = { name: "Agent", permissions };
  const answer = await mara.write("POST", "/access-tokens/issue", body);
  return issuedTokenSchema.parse(answer.body).token;
}

interface Circumstances {
  readonly token?: string;
  readonly fetch?: typeof fetch;
}

/** Runs the tool as an agent does, with nothing but a token and files. */
async function start(words: readonly string[], circumstances: Circumstances = {}) {
  let output = "";
  const exitCode = await run([...words, "--json"], {
    variables: { KNIT_CMS_TOKEN: circumstances.token ?? token, KNIT_CMS_URL: ORIGIN },
    fetch: circumstances.fetch ?? environment.fetch,
    standardInput: Readable.from([]),
    isInteractive: false,
    askSecret: async () => Promise.reject(new Error("Nobody is there")),
    writeOutput: (text) => {
      output += text;
    },
    writeError: () => {},
    workingDirectory: directory,
    homeDirectory: directory,
    version: "1.2.3",
    time: { now: () => performance.now(), pause: async () => {} },
  });
  return { exitCode, value: z.json().parse(JSON.parse(output)) };
}

async function succeed(...words: string[]): Promise<JsonValue> {
  const { exitCode, value } = await start(words);
  if (exitCode !== 0) throw new Error(`${words.join(" ")}: ${exitCode} ${JSON.stringify(value)}`);
  return value;
}

const write = async (name: string, content: Buffer | object) =>
  writeFile(join(directory, name), Buffer.isBuffer(content) ? content : JSON.stringify(content));

/** The CMS does what it is asked, and then the connection breaks. */
const loseAnswers: typeof fetch = async (...request) => {
  const answer = await environment.fetch(...request);
  if (request[1]?.method === "POST") throw new TypeError("fetch failed");
  return answer;
};

const pictureSchema = z.object({ id: z.uuid(), url: z.url() });
const uploadedSchema = z.object({ results: z.array(z.object({ picture: pictureSchema })) });
const savedSchema = z.object({ id: z.uuid(), version: z.int() });
const totalSchema = z.object({ total: z.int() });

const countPictures = async () => totalSchema.parse(await succeed("picture", "list")).total;

async function readBanners() {
  const caller = createCaller(environment.platform.url, environment.proofs);
  return (await caller.send("GET", "/internal/v1/content/banner")).body;
}

describe("the tool with the real CMS", () => {
  // [test:cms-cli/sc-001#1]
  it("brings a banner with two pictures from files to the players", async () => {
    await write("phone.png", createPng(800, 600));
    await write("desktop.png", createPng(1920, 640));
    const alt = "A sheep on a meadow";
    await write("pictures.json", [
      { file: "phone.png", alt },
      { file: "desktop.png", alt },
    ]);
    const { results } = uploadedSchema.parse(
      await succeed("picture", "upload", "--manifest", "pictures.json"),
    );
    const [phone, desktop] = results.map(({ picture }) => picture);

    const title = { en: "Written by an agent" };
    const pictures = { phone: { id: phone?.id }, desktop: { id: desktop?.id } };
    await write("banner.json", { ...describeBanner("any"), title, pictures });
    const draft = savedSchema.parse(
      await succeed("doc", "create", "banners", "--file", "banner.json"),
    );
    expect(await readBanners()).toMatchObject({ entries: [] });

    const published = await succeed("doc", "publish", "banners", draft.id, "--version", "1");
    expect(published).toMatchObject({ state: "accepted", version: 1 });
    expect(await succeed("doc", "status", "banners", draft.id)).toMatchObject({
      publications: [{ state: "accepted", operation: "publish" }],
    });
    expect(await readBanners()).toMatchObject({
      entries: [{ id: draft.id, document: { title, pictures: { phone: { alt: { en: alt } } } } }],
    });
    // The address is the one of the stored file, and not of the panel.
    const stored = `${environment.storage.endpoint}/${environment.storage.bucket}/`;
    expect(phone?.url.startsWith(`${stored}public/cms/`)).toBe(true);
    expect(await environment.storage.readSize(phone?.url.replace(stored, "") ?? "")).toBe(
      createPng(800, 600).length,
    );
  });

  it("changes a document on top of the latest version, and shows why it cannot be published", async () => {
    await write("notice.json", { ...describeBanner("Before"), pictures: null });
    const { id } = savedSchema.parse(
      await succeed("doc", "create", "banners", "--file", "notice.json"),
    );
    await write("change.json", { title: { en: "After" } });
    const change = ["doc", "update", "banners", id, "--file", "change.json", "--version", "1"];
    expect(await succeed(...change)).toMatchObject({
      version: 2,
      savedBy: "Mara",
      document: { title: { en: "After" }, audience: describeBanner("any").audience },
    });
    expect(await start(change)).toMatchObject({
      exitCode: 5,
      value: { error: { code: "conflict", latest: { version: 2, savedBy: "Mara" } } },
    });

    const refused = await start(["doc", "publish", "banners", id, "--version", "2"]);
    expect(refused).toMatchObject({ exitCode: 6, value: { error: { code: "refused" } } });
    expect(JSON.stringify(refused.value)).toContain("pictures");
    expect(await succeed("doc", "list", "banners")).toMatchObject({
      documents: expect.arrayContaining([expect.objectContaining({ id, version: 2 })]),
    });
  });

  it("describes a kind well enough to write a document", async () => {
    expect(await succeed("kinds")).toMatchObject({
      kinds: expect.arrayContaining([expect.objectContaining({ name: "games", mayEdit: true })]),
    });
    expect(await succeed("doc", "fields", "banners")).toMatchObject({
      schema: { type: "object", required: expect.arrayContaining(["title", "pictures"]) },
    });
    await write("typo.json", { titel: { en: "Wrong" } });
    expect(await start(["doc", "create", "banners", "--file", "typo.json"])).toMatchObject({
      exitCode: 2,
      value: { error: { reasons: [{ field: "titel", code: "unknown_field" }] } },
    });
  });

  it("finds an upload again whose answer was lost, and leaves no second one", async () => {
    await write("lost.png", createPng(20, 10));
    const before = await countPictures();
    const upload = ["picture", "upload", "lost.png", "--decorative"];
    const { exitCode, value } = await start(upload, { fetch: loseAnswers });
    expect({ exitCode, value }).toMatchObject({ exitCode: 0, value: { width: 20, height: 10 } });
    expect(await countPictures()).toBe(before + 1);
  });

  it("manages pictures, and shows why the CMS refuses one", async () => {
    await write("wool.webp", Buffer.from("no picture"));
    const refused = await start(["picture", "upload", "wool.webp", "--alt", "Wool"]);
    expect(refused).toMatchObject({
      exitCode: 2,
      value: { error: { message: "The file is no JPEG, PNG, WebP or AVIF picture" } },
    });
    await write("wool.png", createPng(30, 30));
    const { id } = pictureSchema.parse(
      await succeed("picture", "upload", "wool.png", "--alt", "Woll"),
    );
    await succeed("picture", "update", id, "--alt", "Wool");
    expect(await succeed("picture", "get", id)).toMatchObject({ alt: "Wool", decorative: false });
    expect(await succeed("picture", "delete", id)).toEqual({ deleted: id });
    expect((await start(["picture", "get", id])).exitCode).toBe(4);
  });

  it("does no more than its token allows", async () => {
    const drafts = await issue(["content.edit"]);
    const { exitCode, value } = await start(["auth", "status"], { token: drafts });
    expect({ exitCode, value }).toMatchObject({
      exitCode: 0,
      value: { administrator: { name: "Mara" }, permissions: ["content.edit"], url: ORIGIN },
    });
    await write("draft.json", { ...describeBanner("Draft"), pictures: null });
    const create = ["doc", "create", "banners", "--file", "draft.json"];
    const { id } = savedSchema.parse((await start(create, { token: drafts })).value);
    const publish = ["doc", "publish", "banners", id, "--version", "1"];
    expect(await start(publish, { token: drafts })).toMatchObject({
      exitCode: 3,
      value: { error: { code: "forbidden" } },
    });
    const wrong = `${drafts.slice(0, -4)}aaaa`;
    expect(await start(["kinds"], { token: wrong })).toMatchObject({
      exitCode: 3,
      value: { error: { code: "unauthorized" } },
    });
  });
});
