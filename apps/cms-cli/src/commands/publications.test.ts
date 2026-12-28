import { describe, expect, it } from "vitest";

import {
  brokenConnection,
  createDesk,
  createPage,
  createPublication,
  DOCUMENT,
  DRAFT,
  PUBLICATION,
  refusal,
} from "../cms-stand-in.ts";

const PUBLISH = `POST /banners/${DOCUMENT}/publish`;
const ASK = `GET /publications/${PUBLICATION}?depth=0`;
const HISTORY = `GET /publications?where[documentId][equals]=${DOCUMENT}&sort=-createdAt&depth=0&limit=100`;
const publish = ["doc", "publish", "banners", DOCUMENT, "--version", "3"];
const shown = ({ kind: _kind, documentId: _id, ...rest }: ReturnType<typeof createPublication>) =>
  rest;

/** The answer after waiting in vain. */
const silent = (seconds: number) => ({
  exitCode: 8,
  value: {
    error: {
      code: "unknown_result",
      message: expect.stringContaining(`no result after ${seconds} seconds`),
      publication: PUBLICATION,
    },
  },
});

describe("publications", () => {
  // [test:cms-cli/fr-010#1]
  it("publishes, withdraws, schedules, cancels and shows them", async () => {
    const withdrawn = createPublication({ operation: "withdraw", version: 4 });
    const schedule = { publications: [PUBLICATION], version: 5 };
    const desk = await createDesk({
      [PUBLISH]: [200, createPublication({ state: "waiting", answeredAt: null })],
      // The CMS is away for a moment, which says nothing about the publication.
      [ASK]: (_sent, count) =>
        [
          [200, createPublication({ state: "sending", answeredAt: null })] as const,
          brokenConnection(),
          [200, createPublication()] as const,
        ][count - 1] ?? [200, createPublication({ state: "scheduled" })],
      [`POST /banners/${DOCUMENT}/withdraw`]: [200, withdrawn],
      [`POST /banners/${DOCUMENT}/schedule`]: [200, schedule],
      [`POST /banners/${DOCUMENT}/cancel`]: [200, { state: "cancelled" }],
      [`GET /banners/${DOCUMENT}/draft`]: [200, DRAFT],
      [HISTORY]: [200, createPage([withdrawn, createPublication()])],
    });

    expect(await desk.ask(...publish)).toEqual({ exitCode: 0, value: shown(createPublication()) });
    expect(desk.requests[0]?.body).toEqual({ version: 3 });
    expect(desk.requests).toHaveLength(4);
    expect(desk.pauses).toEqual([1000, 1000, 1000]);

    const withdraw = ["doc", "withdraw", "banners", DOCUMENT, "--version", "3"];
    expect((await desk.ask(...withdraw)).value).toEqual(shown(withdrawn));

    const later = ["doc", "schedule", "banners", DOCUMENT, "--version", "3"];
    const times = [
      "--publish-at",
      "2027-01-31T18:00:00+01:00",
      "--withdraw-at",
      "2027-02-01T00:00:00Z",
    ];
    expect(await desk.ask(...later, ...times)).toEqual({ exitCode: 0, value: schedule });
    expect(desk.requests.at(-2)?.body).toEqual({
      version: 3,
      publishAt: "2027-01-31T17:00:00.000Z",
      withdrawAt: "2027-02-01T00:00:00.000Z",
    });

    expect(await desk.ask("doc", "cancel", "banners", DOCUMENT, PUBLICATION)).toEqual({
      exitCode: 0,
      value: { state: "cancelled" },
    });
    expect(desk.requests.at(-1)?.body).toEqual({ publication: PUBLICATION });

    expect((await desk.ask("doc", "status", "banners", DOCUMENT)).value).toEqual({
      publications: [shown(withdrawn), shown(createPublication())],
    });
  });

  // [test:cms-cli/fr-010-refused#1]
  it("shows each reason of a refusal with its field", async () => {
    const reasons = [
      { field: "name.en", code: "required", message: "A name is needed" },
      { field: "phone.alt", code: "required", message: "A text is needed" },
    ];
    const desk = await createDesk({
      [PUBLISH]: [200, createPublication({ state: "sending" })],
      [ASK]: [200, createPublication({ state: "refused", reasons })],
    });
    expect(await desk.ask(...publish)).toEqual({
      exitCode: 6,
      value: {
        error: {
          code: "refused",
          message: "Version 3 was refused",
          reasons,
          publication: PUBLICATION,
        },
      },
    });
    const { error, output } = await desk.run(publish);
    expect(output).toBe("");
    expect(error).toContain("name.en: A name is needed (required)");
    expect(error).toContain("phone.alt: A text is needed (required)");
  });

  it.each([
    [{ state: "outdated", currentVersion: 7 }, "version 7 is in force"],
    [{ state: "outdated" }, "replaced by a newer publication"],
    [{ state: "failed" }, "did not answer"],
    [{ state: "cancelled" }, "cancelled"],
  ])("does not call %j a success", async (values, message) => {
    const desk = await createDesk({ [PUBLISH]: [200, createPublication(values)] });
    const { exitCode, error } = await desk.run(publish);
    expect(exitCode).toBe(6);
    expect(error).toContain(message);
  });

  // [test:cms-cli/fr-010-silent#1]
  it("stops waiting and names the publication", async () => {
    const waiting = createPublication({ state: "sending", answeredAt: null });
    const desk = await createDesk({ [PUBLISH]: [200, waiting], [ASK]: [200, waiting] });
    const waited = () => desk.pauses.reduce((sum, pause) => sum + pause, 0);
    expect(await desk.ask(...publish)).toEqual(silent(60));
    expect(waited()).toBe(60_000);
    expect(await desk.ask(...publish, "--wait", "5")).toEqual(silent(5));
    expect(waited()).toBe(65_000);
    expect(await desk.ask(...publish, "--wait", "0")).toEqual(silent(0));
    expect(waited()).toBe(65_000);
    expect(desk.requests.filter(({ method }) => method === "POST")).toHaveLength(3);
  });

  it("does not claim that nothing happened if it loses the right to look", async () => {
    const desk = await createDesk({
      [PUBLISH]: [200, createPublication({ state: "sending" })],
      [ASK]: [401, refusal("No")],
    });
    expect(await desk.ask(...publish)).toMatchObject({
      exitCode: 8,
      value: { error: { publication: PUBLICATION } },
    });
  });

  it("notices a schedule that was refused, although the CMS answers with success", async () => {
    const reasons = [{ field: "name", code: "required", message: "A name is needed" }];
    const desk = await createDesk({
      [`POST /banners/${DOCUMENT}/schedule`]: [200, { publications: [PUBLICATION], version: 3 }],
      [ASK]: [200, createPublication({ state: "refused", reasons })],
    });
    expect(
      await desk.ask(
        "doc",
        "schedule",
        "banners",
        DOCUMENT,
        "--version",
        "3",
        "--publish-at",
        "2027-01-31T18:00:00Z",
      ),
    ).toMatchObject({ exitCode: 6, value: { error: { reasons } } });
  });

  it("tells a document that was never published from one that does not exist", async () => {
    const draft = `GET /banners/${DOCUMENT}/draft`;
    const status = ["doc", "status", "banners", DOCUMENT];
    const known = await createDesk({ [HISTORY]: [200, createPage([])], [draft]: [200, DRAFT] });
    expect(await known.ask(...status)).toEqual({ exitCode: 0, value: { publications: [] } });
    // The list also has the publications of another kind.
    const unknown = await createDesk({
      [HISTORY]: [200, createPage([createPublication()])],
      [draft]: [404, refusal("Not found")],
    });
    expect(await unknown.ask(...status)).toMatchObject({ exitCode: 4 });
  });
});
