/* oxlint-disable eslint/no-await-in-loop -- the commands of a test run one after the other */
import { Readable } from "node:stream";

import { describe, expect, it } from "vitest";

import {
  brokenConnection,
  createDesk,
  createPage,
  DESCRIBED,
  DOCUMENT,
  DRAFT,
  KIND,
  refusal,
} from "../cms-stand-in.ts";

const BANNER = { name: "Winter", picture: null };
const SAVE = `POST /banners/${DOCUMENT}/draft`;

describe("documents", () => {
  // [test:cms-cli/fr-009#1]
  it("lists, reads, describes and saves them without publishing", async () => {
    const preview = {
      url: "https://knit.example/preview/x",
      expiresAt: "2026-12-28T11:00:00.000Z",
    };
    const desk = await createDesk({
      "GET /document-kinds": [200, { kinds: [KIND] }],
      "GET /document-kinds/banners": [200, DESCRIBED],
      "GET /banners?depth=0&limit=5&page=2": [
        200,
        {
          docs: [{ id: DOCUMENT, version: 3, updatedAt: DRAFT.savedAt, name: "Winter" }],
          totalDocs: 6,
          page: 2,
          totalPages: 2,
        },
      ],
      [`GET /banners/${DOCUMENT}/draft`]: [200, DRAFT],
      "POST /banners/draft": [201, { ...DRAFT, version: 1 }],
      [SAVE]: [200, { ...DRAFT, version: 4 }],
      [`POST /banners/${DOCUMENT}/preview`]: [200, preview],
      "POST /banners/take-over": [200, { takenOver: 2 }],
    });

    expect((await desk.ask("kinds")).value).toEqual({ kinds: [KIND] });
    expect((await desk.ask("doc", "fields", "banners")).value).toEqual(DESCRIBED);
    expect((await desk.ask("doc", "list", "banners", "--limit", "5", "--page", "2")).value).toEqual(
      {
        documents: [{ id: DOCUMENT, title: "Winter", version: 3, savedAt: DRAFT.savedAt }],
        page: 2,
        totalPages: 2,
        total: 6,
      },
    );
    expect((await desk.ask("doc", "get", "banners", DOCUMENT)).value).toEqual(DRAFT);

    await desk.write("banner.json", JSON.stringify(BANNER));
    expect(await desk.ask("doc", "create", "banners", "--file", "banner.json")).toEqual({
      exitCode: 0,
      value: { ...DRAFT, version: 1 },
    });
    expect(desk.requests.at(-1)?.body).toEqual({ document: BANNER });
    const piped = { standardInput: Readable.from([JSON.stringify(BANNER)]) };
    expect((await desk.run(["doc", "create", "banners", "--file", "-"], piped)).exitCode).toBe(0);
    expect(desk.requests.at(-1)?.body).toEqual({ document: BANNER });

    const update = ["doc", "update", "banners", DOCUMENT, "--file"];
    await desk.ask(...update, "banner.json", "--version", "3");
    expect(desk.requests.at(-1)?.body).toEqual({ version: 3, document: BANNER });
    // What `doc get` shows to people is a file for `doc update` as well.
    const { output } = await desk.run(["doc", "get", "banners", DOCUMENT]);
    await desk.write("saved.json", output);
    expect((await desk.ask(...update, "saved.json")).value).toEqual({ ...DRAFT, version: 4 });
    expect(desk.requests.at(-1)?.body).toEqual({ version: 3, document: DRAFT.document });

    expect((await desk.ask("doc", "preview", "banners", DOCUMENT, "--version", "3")).value).toEqual(
      preview,
    );
    expect((await desk.ask("doc", "take-over", "banners")).value).toEqual({ takenOver: 2 });
    expect(desk.requests.filter(({ path }) => path.endsWith("/publish"))).toEqual([]);
  });

  // [test:cms-cli/fr-009-conflict#1]
  it("shows who saved the latest version and when", async () => {
    const latest = { version: 5, savedAt: "2026-12-28T10:30:00.000Z", savedBy: "Grace" };
    const desk = await createDesk({ [SAVE]: [409, refusal("Saved meanwhile", { latest })] });
    await desk.write("saved.json", JSON.stringify(DRAFT));
    const words = ["doc", "update", "banners", DOCUMENT, "--file", "saved.json"];
    expect(await desk.ask(...words)).toEqual({
      exitCode: 5,
      value: { error: { code: "conflict", message: "Saved meanwhile", latest } },
    });
    const { error } = await desk.run(words);
    expect(error).toContain("Version 5 was saved by Grace at 2026-12-28T10:30:00.000Z");
  });

  it("shows each place that does not fit", async () => {
    const reasons = [{ field: "titel", code: "unknown_field", message: "Does not exist" }];
    const desk = await createDesk({ "POST /banners/draft": [400, refusal("Wrong", { reasons })] });
    await desk.write("banner.json", "{}");
    const words = ["doc", "create", "banners", "--file", "banner.json"];
    expect(await desk.ask(...words)).toMatchObject({ exitCode: 2, value: { error: { reasons } } });
    expect((await desk.run(words)).error).toContain("titel: Does not exist (unknown_field)");
  });

  it("does not send a change again whose answer was lost", async () => {
    for (const reply of [
      brokenConnection(),
      new DOMException("Too late", "TimeoutError"),
      [502, "<html>"],
      [500, "<html>"],
      [201, '{"id":'],
    ] as const) {
      const desk = await createDesk({ "POST /banners/draft": reply });
      await desk.write("banner.json", "{}");
      expect(await desk.ask("doc", "create", "banners", "--file", "banner.json")).toMatchObject({
        exitCode: 8,
        value: { error: { code: "unknown_result" } },
      });
      expect(desk.requests).toHaveLength(1);
    }
  });

  it("refuses a file that is about another document or has no version", async () => {
    const desk = await createDesk();
    await desk.write(
      "other.json",
      JSON.stringify({ ...DRAFT, id: DOCUMENT.replace("0198", "0199") }),
    );
    await desk.write("banner.json", JSON.stringify(BANNER));
    for (const file of ["other.json", "banner.json"])
      expect(await desk.ask("doc", "update", "banners", DOCUMENT, "--file", file)).toMatchObject({
        exitCode: 2,
      });
  });

  it.each([
    ['{\n  "a": x\n}', "line 2, column 8"],
    ['{\n  "a": 1,\n}', "line 3, column 1"],
    ["[1,]", "line 1, column 4"],
    ['{"a": 1 "b": 2}', "line 1, column 9"],
    ['{"a": tru', "line 1, column 10: it ends too early"],
    ["", "line 1, column 1: it ends too early"],
  ])("names the place of the error in %j", async (content, place) => {
    const desk = await createDesk();
    await desk.write("banner.json", content);
    const { exitCode, error } = await desk.run([
      "doc",
      "create",
      "banners",
      "--file",
      "banner.json",
    ]);
    expect(exitCode).toBe(2);
    expect(error).toContain(`banner.json is no valid JSON at ${place}\n`);
  });

  it("explains a file that cannot be used", async () => {
    const desk = await createDesk();
    await desk.write("list.json", "[]");
    await desk.write("bytes.json", Uint8Array.of(0xff, 0xfe));
    for (const [file, problem] of [
      ["missing.json", "missing.json does not exist"],
      [".", ". is a directory"],
      ["list.json", "has to contain a JSON object"],
      ["bytes.json", "is not UTF-8"],
    ] as const) {
      const { exitCode, error } = await desk.run(["doc", "create", "banners", "--file", file]);
      expect(exitCode).toBe(2);
      expect(error).toContain(problem);
    }
  });

  it("lists a kind without a title", async () => {
    const desk = await createDesk({
      "GET /document-kinds/settings": [200, { ...DESCRIBED, name: "settings", title: null }],
      "GET /settings?depth=0&limit=20&page=1": [
        200,
        createPage([{ id: DOCUMENT, version: 1, updatedAt: DRAFT.savedAt }]),
      ],
    });
    expect(await desk.ask("doc", "list", "settings")).toMatchObject({
      value: { documents: [{ title: null }] },
    });
  });
});
