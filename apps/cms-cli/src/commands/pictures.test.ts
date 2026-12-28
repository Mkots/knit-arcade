/* oxlint-disable eslint/no-await-in-loop -- the commands of a test run one after the other */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  acceptUpload,
  brokenConnection,
  createDesk,
  createPage,
  createRow,
  PICTURE,
  readUpload,
  refusal,
  refusedConnection,
  type Sent,
} from "../cms-stand-in.ts";

const UPLOAD = "POST /pictures?depth=0";
const FIND = "GET /pictures?where[uploadKey][equals]=<key>&depth=0&limit=1";
const SHOWN = {
  id: PICTURE,
  url: "https://media.example/public/cms/x/a.webp",
  width: 2,
  height: 1,
  bytes: 4,
  type: "image/webp",
  alt: "A sheep",
  decorative: false,
};
const uploads = (requests: readonly Sent[]) =>
  requests.filter(({ method }) => method === "POST").map((sent) => readUpload(sent).name);

const resultsSchema = z.object({
  results: z.array(
    z.object({
      file: z.string(),
      picture: z.object({ alt: z.string().nullable() }).optional(),
      error: z.object({ code: z.string(), message: z.string() }).optional(),
    }),
  ),
});

describe("one picture", () => {
  // [test:cms-cli/fr-011#1]
  it("is uploaded with its text or the mark, and one of them is demanded", async () => {
    const desk = await createDesk({
      [UPLOAD]: (sent) => {
        const { payload } = readUpload(sent);
        return [201, { doc: createRow({ alt: null, ...payload }) }];
      },
    });
    for (const [name, type] of [
      ["a.webp", "image/webp"],
      ["a.JPG", "image/jpeg"],
      ["a.png", "image/png"],
      ["a.avif", "image/avif"],
    ] as const) {
      await desk.write(name, "file");
      expect(await desk.ask("picture", "upload", name, "--alt", "A sheep")).toEqual({
        exitCode: 0,
        value: SHOWN,
      });
      expect(desk.requests.at(-1)?.body).toMatchObject({
        name,
        type,
        content: "file",
        payload: { alt: "A sheep" },
      });
    }
    const decorative = await desk.ask("picture", "upload", "a.png", "--decorative");
    expect(decorative.value).toEqual({ ...SHOWN, alt: null, decorative: true });
    const keys = desk.requests.map((sent) => readUpload(sent).payload.uploadKey);
    expect(new Set(keys).size).toBe(5);

    for (const options of [[], ["--alt", " "], ["--alt", "A sheep", "--decorative"]])
      expect((await desk.ask("picture", "upload", "a.png", ...options)).exitCode).toBe(2);
    expect((await desk.ask("picture", "upload", "missing.png", "--decorative")).exitCode).toBe(2);
    expect(desk.requests).toHaveLength(5);
  });

  // [test:cms-cli/fr-011-refused#1]
  it("shows why the CMS refuses it", async () => {
    const message = "The file is no JPEG, PNG, WebP or AVIF picture";
    const desk = await createDesk({ [UPLOAD]: [400, refusal(message)] });
    await desk.write("a.png", "text");
    const words = ["picture", "upload", "a.png", "--decorative"];
    expect(await desk.ask(...words)).toEqual({
      exitCode: 2,
      value: { error: { code: "invalid_input", message } },
    });
    expect((await desk.run(words)).error).toContain(message);
    expect(uploads(desk.requests)).toHaveLength(2);
  });

  // [test:cms-cli/fr-013#1]
  it("is found if the answer was lost, and never sent twice", async () => {
    for (const lost of [
      brokenConnection(),
      new DOMException("Too late", "TimeoutError"),
      [504, "<html>"],
      [500, refusal("Something went wrong.")],
    ] as const) {
      const desk = await createDesk({
        [UPLOAD]: lost,
        // It arrives a little later.
        [FIND]: ({ url }, count) => {
          const uploadKey = new URL(url).searchParams.get("where[uploadKey][equals]");
          return [200, createPage(count === 1 ? [] : [createRow({ uploadKey })])];
        },
      });
      await desk.write("a.webp", "file");
      expect(await desk.ask("picture", "upload", "a.webp", "--alt", "A sheep")).toEqual({
        exitCode: 0,
        value: SHOWN,
      });
      const [upload, ...searches] = desk.requests;
      const key = upload && readUpload(upload).payload.uploadKey;
      expect(searches).toHaveLength(2);
      for (const { path } of searches) expect(path).toContain(`=${key}&`);
    }
  });

  // [test:cms-cli/fr-013-unknown#1]
  it("has an unknown result if it is not found", async () => {
    for (const found of [
      [200, createPage([])],
      // The answer of a CMS that does not know the key.
      [200, createPage([createRow()])],
      refusedConnection(),
    ] as const) {
      const desk = await createDesk({ [UPLOAD]: brokenConnection(), [FIND]: found });
      await desk.write("a.webp", "file");
      expect(await desk.ask("picture", "upload", "a.webp", "--decorative")).toMatchObject({
        exitCode: 8,
        value: { error: { code: "unknown_result" } },
      });
      expect(uploads(desk.requests)).toHaveLength(1);
      expect(desk.pauses.length).toBeGreaterThan(1);
    }
  });

  it("is not looked for if nothing can have arrived", async () => {
    const desk = await createDesk({ [UPLOAD]: refusedConnection() });
    await desk.write("a.webp", "file");
    expect(await desk.ask("picture", "upload", "a.webp", "--decorative")).toMatchObject({
      exitCode: 7,
    });
    expect(desk.requests).toHaveLength(1);
  });
});

describe("several pictures", () => {
  const upload = ["picture", "upload", "--manifest", "sub/list.json"];
  const LIST = [
    { file: "a.webp", alt: "A sheep" },
    { file: "../b.png", decorative: true },
    { file: "c.avif", alt: "A cap" },
  ];

  async function createDeskWithList(routes: Parameters<typeof createDesk>[0]) {
    const desk = await createDesk(routes);
    await mkdir(join(desk.directory, "sub"));
    await desk.write("sub/list.json", JSON.stringify(LIST));
    for (const name of ["sub/a.webp", "b.png", "sub/c.avif"]) await desk.write(name, "file");
    return desk;
  }

  // [test:cms-cli/fr-012#1]
  it("are uploaded in their order, also after a refused one", async () => {
    const desk = await createDeskWithList({
      [UPLOAD]: (sent) =>
        readUpload(sent).name === "b.png"
          ? [400, refusal("The picture is too large")]
          : acceptUpload(sent),
    });
    const { exitCode, value } = await desk.ask(...upload);
    expect(exitCode).toBe(2);
    expect(resultsSchema.parse(value).results).toEqual([
      { file: "a.webp", picture: { alt: "A sheep" } },
      { file: "../b.png", error: { code: "invalid_input", message: "The picture is too large" } },
      { file: "c.avif", picture: { alt: "A cap" } },
    ]);
    expect(uploads(desk.requests)).toEqual(["a.webp", "b.png", "c.avif"]);
    expect(desk.requests.map((sent) => readUpload(sent).payload)).toMatchObject([
      { alt: "A sheep" },
      { decorative: true },
      { alt: "A cap" },
    ]);

    const all = await createDeskWithList({ [UPLOAD]: acceptUpload });
    expect((await all.ask(...upload)).exitCode).toBe(0);

    // Everything is checked before the first upload.
    const sent = all.requests.length;
    for (const list of [
      [...LIST, { file: "missing.png", alt: "Nothing" }],
      [...LIST, { file: "a.webp" }],
      [...LIST, { file: "a.webp", alt: "A sheep", decorative: true }],
      [...LIST, { file: "a.webp", alt: "A sheep", text: "x" }],
      [...LIST, { file: ".", decorative: true }],
      [],
      {},
    ]) {
      await all.write("sub/list.json", JSON.stringify(list));
      expect(await all.ask(...upload)).toMatchObject({
        exitCode: 2,
        value: { error: { code: "invalid_input" } },
      });
    }
    expect(all.requests).toHaveLength(sent);
  });

  it.each([
    [[401, refusal("No")], 3, "unauthorized"],
    [[403, refusal("No")], 3, "forbidden"],
    [refusedConnection(), 7, "unavailable"],
  ] as const)("are not tried any more after %j", async (reply, exitCode, code) => {
    const desk = await createDeskWithList({ [UPLOAD]: reply });
    const answer = await desk.ask(...upload);
    expect(answer.exitCode).toBe(exitCode);
    const { results } = resultsSchema.parse(answer.value);
    expect(results.map(({ error }) => error?.code)).toEqual([code, code, code]);
    expect(results[2]?.error?.message).toContain("Not tried");
    expect(uploads(desk.requests)).toHaveLength(1);
  });

  it("are not tried any more if the CMS is gone after an upload", async () => {
    const desk = await createDeskWithList({
      [UPLOAD]: brokenConnection(),
      [FIND]: refusedConnection(),
    });
    const answer = await desk.ask(...upload);
    expect(answer.exitCode).toBe(8);
    const { results } = resultsSchema.parse(answer.value);
    expect(results.map(({ error }) => error?.code)).toEqual([
      "unknown_result",
      "unavailable",
      "unavailable",
    ]);
    expect(uploads(desk.requests)).toHaveLength(1);
  });
});

describe("stored pictures", () => {
  // [test:cms-cli/fr-014#1]
  it("are listed, read, changed and deleted, but not while players see them", async () => {
    const one = `/pictures/${PICTURE}?depth=0`;
    const desk = await createDesk({
      "GET /pictures?depth=0&limit=5&page=1": [200, createPage([createRow()])],
      [`GET ${one}`]: [200, createRow()],
      [`PATCH ${one}`]: ({ body }) => [
        200,
        { message: "Updated", doc: createRow(z.looseObject({}).parse(body)) },
      ],
      [`DELETE ${one}`]: (_sent, count) =>
        count === 1
          ? [409, refusal("Players see this picture in: banner 1", { usage: ["banner 1"] })]
          : [200, createRow()],
    });
    expect((await desk.ask("picture", "list", "--limit", "5")).value).toEqual({
      pictures: [SHOWN],
      page: 1,
      totalPages: 1,
      total: 1,
    });
    expect((await desk.ask("picture", "get", PICTURE)).value).toEqual(SHOWN);

    expect((await desk.ask("picture", "update", PICTURE, "--alt", "A cap")).value).toEqual({
      ...SHOWN,
      alt: "A cap",
    });
    expect((await desk.ask("picture", "update", PICTURE, "--decorative")).value).toEqual({
      ...SHOWN,
      alt: null,
      decorative: true,
    });

    expect(await desk.ask("picture", "delete", PICTURE)).toEqual({
      exitCode: 5,
      value: { error: { code: "conflict", message: "Players see this picture in: banner 1" } },
    });
    expect(await desk.ask("picture", "delete", PICTURE)).toEqual({
      exitCode: 0,
      value: { deleted: PICTURE },
    });
  });
});
