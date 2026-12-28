/* oxlint-disable eslint/no-await-in-loop -- the commands of a test run one after the other */
import { describe, expect, it } from "vitest";

import {
  brokenConnection,
  createDesk,
  createPage,
  createPublication,
  createRow,
  CURRENT,
  DESCRIBED,
  DOCUMENT,
  DRAFT,
  KIND,
  ORIGIN,
  PICTURE,
  PUBLICATION,
  refusal,
  refusedConnection,
} from "./cms-stand-in.ts";

const routes = {
  "GET /access-tokens/current": [200, CURRENT],
  "GET /document-kinds": [200, { kinds: [KIND] }],
  "GET /document-kinds/banners": [200, DESCRIBED],
  "GET /banners?depth=0&limit=20&page=1": [200, createPage([])],
  [`GET /banners/${DOCUMENT}/draft`]: [200, DRAFT],
  "POST /banners/draft": [201, DRAFT],
  [`POST /banners/${DOCUMENT}/draft`]: [200, DRAFT],
  [`POST /banners/${DOCUMENT}/publish`]: [200, createPublication()],
  [`POST /banners/${DOCUMENT}/withdraw`]: [200, createPublication()],
  [`POST /banners/${DOCUMENT}/schedule`]: [200, { publications: [PUBLICATION], version: 3 }],
  [`GET /publications/${PUBLICATION}?depth=0`]: [200, createPublication({ state: "scheduled" })],
  [`POST /banners/${DOCUMENT}/cancel`]: [200, { state: "cancelled" }],
  [`GET /publications?where[documentId][equals]=${DOCUMENT}&sort=-createdAt&depth=0&limit=100`]: [
    200,
    createPage([createPublication()]),
  ],
  [`POST /banners/${DOCUMENT}/preview`]: [
    200,
    { url: "https://knit.example/preview/x", expiresAt: "2026-12-28T11:00:00.000Z" },
  ],
  "POST /banners/take-over": [200, { takenOver: 2 }],
  "POST /pictures?depth=0": [201, { doc: createRow() }],
  "GET /pictures?depth=0&limit=20&page=1": [200, createPage([createRow()])],
  [`GET /pictures/${PICTURE}?depth=0`]: [200, createRow()],
  [`PATCH /pictures/${PICTURE}?depth=0`]: [200, { doc: createRow() }],
  [`DELETE /pictures/${PICTURE}?depth=0`]: [200, createRow()],
} as const;

const COMMANDS = [
  "auth status",
  "kinds",
  "doc fields banners",
  "doc list banners",
  `doc get banners ${DOCUMENT}`,
  "doc create banners --file draft.json",
  `doc update banners ${DOCUMENT} --file draft.json`,
  `doc publish banners ${DOCUMENT} --version 3`,
  `doc withdraw banners ${DOCUMENT} --version 3`,
  `doc schedule banners ${DOCUMENT} --version 3 --publish-at 2027-01-31T18:00:00+01:00`,
  `doc cancel banners ${DOCUMENT} ${PUBLICATION}`,
  `doc status banners ${DOCUMENT}`,
  `doc preview banners ${DOCUMENT} --version 3`,
  "doc take-over banners",
  "picture upload a.webp --decorative",
  "picture upload --manifest list.json",
  "picture list",
  `picture get ${PICTURE}`,
  `picture update ${PICTURE} --decorative`,
  `picture delete ${PICTURE}`,
  "auth logout",
];

async function createFullDesk() {
  const desk = await createDesk(routes);
  await desk.write("a.webp", "file");
  await desk.write("list.json", JSON.stringify([{ file: "a.webp", decorative: true }]));
  await desk.write("draft.json", JSON.stringify(DRAFT));
  return desk;
}

describe("the output", () => {
  // [test:cms-cli/fr-015#1]
  it("is one JSON value for programs, with an exit code for each kind of failure", async () => {
    const desk = await createFullDesk();
    for (const command of COMMANDS) {
      const { exitCode, output, error } = await desk.run([...command.split(" "), "--json"]);
      expect([command, exitCode, error]).toEqual([command, 0, ""]);
      expect(output).toMatch(/^[^\n]+\n$/);
      expect(() => void JSON.parse(output)).not.toThrow();
    }

    for (const [reply, exitCode, code] of [
      [[418, refusal("No")], 1, "unexpected"],
      [[200, { nonsense: true }], 1, "unexpected"],
      [[400, refusal("No")], 2, "invalid_input"],
      [[401, refusal("No")], 3, "unauthorized"],
      [[403, refusal("No")], 3, "forbidden"],
      [[404, refusal("No")], 4, "not_found"],
      [[409, refusal("No")], 5, "conflict"],
      [[503, refusal("No")], 7, "unavailable"],
      [[502, "<html>"], 7, "unavailable"],
      [refusedConnection(), 7, "unavailable"],
      [brokenConnection(), 7, "unavailable"],
    ] as const) {
      const failing = await createDesk({ "GET /document-kinds": reply });
      const { value, ...result } = await failing.ask("kinds");
      expect([code, result.exitCode]).toEqual([code, exitCode]);
      expect(value).toEqual({ error: { code, message: expect.stringMatching(/./) } });

      const { output, error } = await failing.run(["kinds"]);
      expect(output).toBe("");
      expect(error).toMatch(/^Error: ./);
    }
  });

  it("is text for people without --json", async () => {
    const desk = await createFullDesk();
    for (const command of COMMANDS) {
      const { exitCode, output, error } = await desk.run(command.split(" "));
      expect([command, exitCode, error]).toEqual([command, 0, ""]);
      expect(output).toMatch(/^[^{]|^\{\n/);
    }
  });

  it.each([
    [["nonsense"]],
    [["doc", "nonsense"]],
    [[]],
    [["doc"]],
    [["doc", "get", "banners"]],
    [["doc", "get", "banners", "not-an-id"]],
    [["doc", "get", "../pictures", DOCUMENT]],
    [["doc", "list", "banners", "--limit", "0"]],
    [["doc", "list", "banners", "--nonsense"]],
    [["doc", "publish", "banners", DOCUMENT]],
    [["doc", "schedule", "banners", DOCUMENT, "--version", "3"]],
    [["doc", "schedule", "banners", DOCUMENT, "--version", "3", "--publish-at", "tomorrow"]],
    [["picture", "upload"]],
  ])("explains the wrong use %j", async (words) => {
    const desk = await createDesk();
    expect(await desk.ask(...words)).toMatchObject({
      exitCode: 2,
      value: { error: { code: "invalid_input" } },
    });
    const { output, error, exitCode } = await desk.run(words);
    expect([exitCode, output]).toEqual([2, ""]);
    expect(error).toContain("Error: ");
  });

  it("has help and a version for both", async () => {
    const desk = await createDesk();
    expect(await desk.run(["--version"])).toEqual({ exitCode: 0, output: "1.2.3\n", error: "" });
    expect(await desk.ask("--version")).toEqual({ exitCode: 0, value: { version: "1.2.3" } });
    expect((await desk.run(["--help"])).output).toContain("Exit codes");
    expect((await desk.run(["doc", "update", "--help"])).output).toContain("--file <path>");
    expect(await desk.ask("doc", "--help")).toMatchObject({
      exitCode: 0,
      value: { help: expect.stringContaining("take-over") },
    });
  });

  it("keeps control characters of the CMS away from a terminal", async () => {
    const label = "Ban\u001B]0;evil\u0007ners\n\u009B31m\u202E";
    const desk = await createDesk({
      "GET /document-kinds": [200, { kinds: [{ ...KIND, label }] }],
      [`GET /banners/${DOCUMENT}/draft`]: [200, { ...DRAFT, document: { name: label } }],
      "GET /document-kinds/banners": [400, refusal(label)],
    });
    for (const words of [
      ["kinds"],
      ["doc", "get", "banners", DOCUMENT],
      ["doc", "fields", "banners"],
    ])
      for (const format of [[], ["--json"]]) {
        const { output, error } = await desk.run([...words, ...format]);
        expect((output + error).replaceAll("\n", "")).not.toMatch(/[\p{Cc}\p{Bidi_Control}]/u);
      }
    // A program still gets every character.
    expect(await desk.ask("kinds")).toMatchObject({ value: { kinds: [{ label }] } });
  });

  it("asks nothing without a terminal", async () => {
    const desk = await createDesk({}, { variables: { KNIT_CMS_URL: ORIGIN } });
    expect(await desk.ask("auth", "login")).toMatchObject({ exitCode: 3 });
    expect(await desk.ask("kinds")).toMatchObject({ exitCode: 3 });
  });
});
