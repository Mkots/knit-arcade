import { settingsKind } from "@knit-arcade/api/administration";
import { SETTINGS_ID } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createPng,
  type Environment,
  achievementKind,
  type Person,
  readCmsAudit,
  readMessage,
  readPublication,
  readPublications,
  readSaved,
  readUploaded,
  startEnvironment,
  upload,
} from "./cms-support.ts";
import { createThingKind, createThings, readThings } from "./platform-stand-ins.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let environment: Environment;
let mara: Person;
let now = new Date();

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: [settingsKind, createThingKind()],
    cmsKinds: [achievementKind],
    clock: () => now,
  });
  await createThings(environment.platform.database);
  mara = await environment.signIn("Owner", "Mara");
});
afterAll(async () => environment[Symbol.asyncDispose]());
beforeEach(() => {
  environment.line.set("open");
});

/** Moves the clock, and lets the CMS do what it does every 5 seconds. */
const pass = async (milliseconds: number) => {
  now = new Date(now.getTime() + milliseconds);
  await environment.deliverDue();
};
const after = (milliseconds: number) => new Date(now.getTime() + milliseconds).toISOString();

const createItem = async (name: string) =>
  readSaved(await mara.create("achievements", { name, rarity: "common" })).id;
const schedule = async (person: Person, id: string, version: number, times: object) =>
  person.write("POST", `/achievements/${id}/schedule`, { version, ...times });
const readScheduled = ({ status, body }: Awaited<ReturnType<typeof schedule>>) => {
  expect(status).toBe(200);
  return z.object({ publications: z.array(z.string()), version: z.number() }).parse(body);
};
const readStates = async (id: string) =>
  (await readPublications(mara, id)).map(({ version, state }) => `${version} ${state}`);
const isInForce = async (name: string) =>
  (await readThings(environment.platform.database)).includes(name);
const readActions = async (id: string) =>
  (await readCmsAudit(mara, `&where[targetId][equals]=${id}`)).map(
    ({ action, name, result }) => `${name} ${action} ${result}`,
  );

describe("a schedule", () => {
  // [test:content-management/fr-011#1]
  it("publishes the chosen version at its time, and withdraws it at the end", async () => {
    const id = await createItem("Scarf");
    const times = { publishAt: after(2 * HOUR), withdrawAt: after(5 * HOUR) };
    expect(readScheduled(await schedule(mara, id, 1, times)).version).toBe(2);
    // A later draft needs a schedule of its own.
    readSaved(await mara.save("achievements", id, { version: 2, name: "Long scarf" }));
    const before = environment.line.countRequests();
    await pass(2 * HOUR - 1000);
    expect(environment.line.countRequests()).toBe(before);
    expect(await readStates(id)).toEqual(["1 scheduled", "2 scheduled"]);

    await pass(1000);
    expect(await readStates(id)).toEqual(["1 accepted", "2 scheduled"]);
    expect(await isInForce("Scarf")).toBe(true);
    await pass(3 * HOUR);
    expect(await readStates(id)).toEqual(["1 accepted", "2 accepted"]);
    expect(await isInForce("Scarf")).toBe(false);
    expect(await isInForce("Long scarf")).toBe(false);
  });

  it("is cancelled before its time, and not afterwards", async () => {
    const id = await createItem("Hat");
    const { publications } = readScheduled(
      await schedule(mara, id, 1, { publishAt: after(HOUR), withdrawAt: after(2 * HOUR) }),
    );
    const cancel = async (publication = "") =>
      mara.write("POST", `/achievements/${id}/cancel`, { publication });
    expect((await cancel(publications[1])).status).toBe(200);
    await pass(HOUR);
    const late = await cancel(publications[0]);
    expect([late.status, readMessage(late)]).toEqual([409, "This is not scheduled any more"]);
    await pass(2 * HOUR);
    expect(await readStates(id)).toEqual(["1 accepted", "2 cancelled"]);
    expect(await isInForce("Hat")).toBe(true);
    expect(await readActions(id)).toEqual(
      expect.arrayContaining(["Mara schedule.create done", "Mara schedule.cancel done"]),
    );
  });

  it("is refused with a wrong time, an old version, an incomplete document or without the right", async () => {
    const id = await createItem("Glove");
    const editor = await environment.signIn("Editor");
    const wrong = [
      {},
      { publishAt: after(0) },
      { withdrawAt: after(-MINUTE) },
      { publishAt: after(HOUR), withdrawAt: after(HOUR) },
      { publishAt: after(2 * HOUR), withdrawAt: after(HOUR) },
      { publishAt: "tomorrow" },
    ];
    for (const times of wrong)
      expect((await schedule(mara, id, 1, times)).status, JSON.stringify(times)).toBe(400);
    expect((await schedule(mara, id, 2, { publishAt: after(HOUR) })).status).toBe(409);
    expect((await schedule(editor, id, 1, { publishAt: after(HOUR) })).status).toBe(403);
    expect(await readStates(id)).toEqual([]);
    expect(await readActions(id)).toContain("Editor schedule.refuse forbidden");

    readSaved(await mara.create("settings", { contactEmail: "help@knit-arcade.test" }));
    const settings = await mara.write("POST", `/settings/${SETTINGS_ID}/schedule`, {
      version: 1,
      withdrawAt: after(HOUR),
    });
    expect(readMessage(settings)).toBe("This document cannot be withdrawn");

    const picture = readUploaded(await upload(mara, createPng(4, 4)));
    readSaved(await mara.save("achievements", id, { version: 1, picture: picture.id }));
    readScheduled(
      await schedule(mara, id, 2, { publishAt: after(HOUR), withdrawAt: after(2 * HOUR) }),
    );
    const [refused, ...others] = await readPublications(mara, id);
    expect(refused).toMatchObject({ state: "refused", version: 2 });
    expect(refused?.reasons?.length).toBeGreaterThan(0);
    expect(others).toEqual([]);
  });

  // [test:content-management/fr-011-outdated#1]
  it("does not send an older version after a newer one was accepted", async () => {
    const id = await createItem("Sock");
    readScheduled(await schedule(mara, id, 1, { publishAt: after(HOUR) }));
    readSaved(await mara.save("achievements", id, { version: 1, name: "Warm sock" }));
    expect(readPublication(await mara.publish("achievements", id, 2)).state).toBe("accepted");
    const before = environment.line.countRequests();
    await pass(HOUR);
    expect(environment.line.countRequests()).toBe(before);
    expect(await readPublications(mara, id)).toMatchObject([
      { version: 1, state: "outdated", currentVersion: 2 },
      { version: 2, state: "accepted" },
    ]);
    expect(await isInForce("Warm sock")).toBe(true);
  });

  // [test:content-management/fr-011-late#1]
  it("is sent in the first round after the CMS was off at its time", async () => {
    const id = await createItem("Mitten");
    readScheduled(await schedule(mara, id, 1, { publishAt: after(HOUR) }));
    now = new Date(now.getTime() + 30 * HOUR);
    await environment.restart();
    await environment.deliverDue();
    expect(await readStates(id)).toEqual(["1 accepted"]);
    expect(await isInForce("Mitten")).toBe(true);
  });

  // [test:content-management/fr-011-rights#1]
  it("is not sent for somebody who was deactivated or lost the permission", async () => {
    const ids = [await createItem("Vest"), await createItem("Shawl"), await createItem("Cape")];
    const people = [
      await environment.signIn("Game operator", "Olga"),
      await environment.signIn("Game operator", "Omar"),
      await environment.signIn("Game operator", "Otto"),
    ];
    for (const [index, person] of people.entries())
      readScheduled(await schedule(person, ids[index] ?? "", 1, { publishAt: after(HOUR) }));
    expect((await mara.write("POST", `/administrators/${people[0]?.id}/deactivate`)).status).toBe(
      200,
    );
    expect((await mara.save("administrators", people[1]?.id ?? "", { roles: [] })).status).toBe(
      200,
    );

    const before = environment.line.countRequests();
    await pass(HOUR);
    expect(environment.line.countRequests()).toBe(before + 1);
    for (const [id, name] of [
      [ids[0], "Olga"],
      [ids[1], "Omar"],
    ] as const) {
      const [publication] = await readPublications(mara, id ?? "");
      expect(publication).toMatchObject({ state: "refused", reasons: [{ code: "forbidden" }] });
      expect(await readActions(id ?? "")).toContain(`${name} schedule.refuse forbidden`);
    }
    expect(await readStates(ids[2] ?? "")).toEqual(["1 accepted"]);
  });

  // [test:content-management/fr-011-unknown#1]
  it("fails after 24 hours without an answer, and is accepted if the platform says so later", async () => {
    const [stored, lost] = [await createItem("Belt"), await createItem("Bag")];
    const publishAt = after(HOUR);
    readScheduled(await schedule(mara, stored, 1, { publishAt }));
    environment.line.set("loses answers");
    await pass(HOUR);
    readScheduled(await schedule(mara, lost, 1, { publishAt: after(1000) }));
    environment.line.set("silent");
    await pass(1000);
    await pass(23 * HOUR);
    expect(await readStates(stored)).toEqual(["1 sending"]);
    expect(await readStates(lost)).toEqual(["1 sending"]);

    await pass(HOUR);
    const [failed] = await readPublications(mara, stored);
    expect(failed).toMatchObject({ state: "failed", reasons: [{ code: "no_answer" }] });
    expect(await readStates(lost)).toEqual(["1 failed"]);
    environment.line.set("open");
    await pass(MINUTE);
    expect(await readStates(stored)).toEqual(["1 accepted"]);
    expect((await readPublications(mara, stored))[0]?.reasons ?? []).toEqual([]);
    // This one never arrived, and nobody sends it so long after its time.
    expect(await readStates(lost)).toEqual(["1 failed"]);
    expect(await isInForce("Bag")).toBe(false);
  });

  it("keeps the picture that it will show", async () => {
    const picture = readUploaded(await upload(mara, createPng(4, 4), { alt: "A cap" }));
    const id = readSaved(
      await mara.create("achievements", { name: "Cap", rarity: "rare", picture: picture.id }),
    ).id;
    const { publications } = readScheduled(await schedule(mara, id, 1, { publishAt: after(HOUR) }));
    readSaved(await mara.save("achievements", id, { version: 1, picture: null }));
    const remove = async () => mara.write("DELETE", `/pictures/${picture.id}`);
    expect((await remove()).status).toBe(409);
    await mara.write("POST", `/achievements/${id}/cancel`, { publication: publications[0] });
    expect((await remove()).status).toBe(200);
  });
});
