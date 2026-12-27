import { settingsKind, siteSettings } from "@knit-arcade/api/administration";
import { SETTINGS_ID } from "@knit-arcade/contracts";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  type Environment,
  achievementKind,
  type Person,
  readMessage,
  readPublication,
  readPublications,
  readSaved,
  startEnvironment,
} from "./cms-support.ts";
import { createCaller, createThingKind, createThings, readThings } from "./platform-stand-ins.ts";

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
  now = new Date();
  environment.line.set("open");
});

const pass = (seconds: number) => {
  now = new Date(now.getTime() + seconds * 1000);
};
const createItem = async (name: string) =>
  readSaved(await mara.create("achievements", { name, rarity: "common" })).id;
const rename = async (id: string, version: number, name: string) =>
  readSaved(await mara.save("achievements", id, { version, name })).version;
/** What the platform has in force for an achievement. */
const readInForce = async (id: string) => {
  const caller = createCaller(environment.platform.url, environment.proofs);
  const { body } = await caller.send("GET", `/internal/v1/definitions/achievement?id=${id}`);
  const entry = z.object({ version: z.number(), document: z.unknown() });
  return z.object({ entries: z.array(entry) }).parse(body).entries[0];
};
const readStates = async (id: string) =>
  (await readPublications(mara, id)).map(({ version, state }) => `${version} ${state}`);

const auditSchema = z.object({ docs: z.array(z.object({ name: z.string(), result: z.string() })) });
const readRefusals = async (id: string) => {
  const query = `where[targetId][equals]=${id}&where[action][equals]=publication.refuse&depth=0`;
  return auditSchema.parse((await mara.read(`/audit-entries?${query}`)).body).docs;
};

describe("a publication", () => {
  // [test:content-management/fr-009#1]
  it("is accepted, or refused with every reason while the version before stays in force", async () => {
    readSaved(await mara.create("settings", { contactEmail: "help@knit-arcade.test" }));
    const accepted = readPublication(await mara.publish("settings", SETTINGS_ID, 1));
    expect(accepted).toMatchObject({ state: "accepted", version: 1, reasons: [] });
    expect(Math.abs(Date.parse(accepted.answeredAt ?? "") - now.getTime())).toBeLessThan(1000);

    const wrong = { version: 1, contactEmail: "no address", notice: "x".repeat(201) };
    readSaved(await mara.save("settings", SETTINGS_ID, wrong));
    const refused = readPublication(await mara.publish("settings", SETTINGS_ID, 2));
    expect(refused).toMatchObject({ state: "refused", version: 2 });
    expect(refused.reasons?.map(({ field, code }) => [field, code])).toEqual([
      ["contactEmail", "invalid"],
      ["notice.en", "too_long"],
    ]);
    const settings = await environment.platform.database
      .transaction()
      .execute(async (tx) => siteSettings(tx));
    expect(settings).toMatchObject({ contactEmail: "help@knit-arcade.test", notice: null });
    expect(await readStates(SETTINGS_ID)).toEqual(["1 accepted", "2 refused"]);
  });

  // [test:content-management/fr-009-lost#1]
  it("waits for an earlier one without an answer, which is then shown as accepted", async () => {
    const id = await createItem("Scarf");
    environment.line.set("loses answers");
    expect(readPublication(await mara.publish("achievements", id, 1)).state).toBe("sending");
    await rename(id, 1, "Taken");
    environment.line.set("open");
    expect(readPublication(await mara.publish("achievements", id, 2)).state).toBe("waiting");
    expect(await readInForce(id)).toMatchObject({ version: 1 });

    pass(2);
    await environment.deliverDue();
    pass(16);
    await environment.deliverDue();
    expect(await readStates(id)).toEqual(["1 accepted", "2 refused"]);
    expect(await readInForce(id)).toMatchObject({ version: 1, document: { name: "Scarf" } });
  });

  it("is repeated after longer and longer pauses while the platform is silent", async () => {
    const id = await createItem("Hat");
    environment.line.set("silent");
    const before = environment.line.countRequests();
    expect(readPublication(await mara.publish("achievements", id, 1)).state).toBe("sending");
    for (const pause of [0.9, 1.3, 1.9, 2.5, 3.9, 4.8]) {
      pass(pause);
      await environment.deliverDue();
    }
    // The first one, and after 1, 2 and 4 seconds with up to a fifth more.
    expect(environment.line.countRequests() - before).toBe(4);
    expect(await readStates(id)).toEqual(["1 sending"]);

    environment.line.set("open");
    pass(3600);
    await environment.deliverDue();
    expect(await readStates(id)).toEqual(["1 accepted"]);
  });

  it("goes on after the CMS stopped between sending and the answer", async () => {
    const id = await createItem("Glove");
    environment.line.set("hangs");
    const start = performance.now();
    await mara.publish("achievements", id, 1);
    expect(performance.now() - start).toBeLessThan(6000);
    // As if the process ended before it stored that there was no answer.
    await sql`
      update cms.publications set next_attempt_at = ${new Date(now.getTime() + 15_000)}
      where document_id = ${id}`.execute(environment.platform.database);
    await environment.restart();
    environment.line.set("open");

    const before = environment.line.countRequests();
    await environment.deliverDue();
    expect(environment.line.countRequests()).toBe(before);
    pass(16);
    await Promise.all([environment.deliverDue(), environment.deliverDue()]);
    expect(environment.line.countRequests()).toBe(before + 1);
    expect(await readStates(id)).toEqual(["1 accepted"]);
  });

  it("replaces one that waits and was never sent", async () => {
    const id = await createItem("Sock");
    environment.line.set("silent");
    await mara.publish("achievements", id, 1);
    await rename(id, 1, "Socks");
    await mara.publish("achievements", id, 2);
    await rename(id, 2, "Pair of socks");
    await mara.publish("achievements", id, 3);
    expect(await readStates(id)).toEqual(["1 sending", "2 outdated", "3 waiting"]);

    environment.line.set("open");
    pass(60);
    await environment.deliverDue();
    pass(60);
    await environment.deliverDue();
    expect(await readStates(id)).toEqual(["1 accepted", "2 outdated", "3 accepted"]);
    expect(await readThings(environment.platform.database)).toContain("Pair of socks");
  });

  it("withdraws with a version of its own, after which the document can return", async () => {
    const id = await createItem("Mitten");
    await mara.publish("achievements", id, 1);
    const withdrawn = readPublication(await mara.publish("achievements", id, 1, "withdraw"));
    expect(withdrawn).toMatchObject({ state: "accepted", operation: "withdraw", version: 2 });
    expect(await readInForce(id)).toMatchObject({ version: 2, document: null });
    expect((await mara.read(`/achievements/${id}`)).body).toMatchObject({
      version: 2,
      name: "Mitten",
    });

    const returned = readPublication(await mara.publish("achievements", id, 2));
    expect(returned).toMatchObject({ state: "accepted", operation: "publish", version: 3 });
    expect(await readInForce(id)).toMatchObject({ version: 3, document: { name: "Mitten" } });
    expect((await mara.publish("settings", SETTINGS_ID, 2, "withdraw")).status).toBe(404);
  });

  it("only sends the version that the administrator saw", async () => {
    const id = await createItem("Cape");
    await rename(id, 1, "Long cape");
    const refused = await mara.publish("achievements", id, 1);
    expect(refused.status).toBe(409);
    expect(readMessage(refused)).toBe("Version 2 is the latest one by now");
    expect(await readPublications(mara, id)).toEqual([]);
  });

  it("is refused without the right, before it is sent, and leaves an entry", async () => {
    const id = await createItem("Belt");
    const editor = await environment.signIn("Editor");
    const before = environment.line.countRequests();
    expect((await editor.publish("achievements", id, 1)).status).toBe(403);
    expect((await environment.send(`/achievements/${id}/publish`, { method: "POST" })).status).toBe(
      403,
    );
    expect(environment.line.countRequests()).toBe(before);
    expect(await readPublications(mara, id)).toEqual([]);
    expect(await readRefusals(id)).toEqual([{ name: "Editor", result: "forbidden" }]);
  });

  it("is not sent for somebody who was deactivated, unless it may be in force already", async () => {
    const operator = await environment.signIn("Game operator");
    const [sent, waiting] = [await createItem("Vest"), await createItem("Shawl")];
    environment.line.set("loses answers");
    await operator.publish("achievements", sent, 1);
    environment.line.set("silent");
    await mara.publish("achievements", waiting, 1);
    await rename(waiting, 1, "Large shawl");
    await operator.publish("achievements", waiting, 2);
    await sql`update cms.administrators set state = 'deactivated' where id = ${operator.id}`.execute(
      environment.platform.database,
    );

    // Nobody says refused before the platform was asked.
    pass(60);
    await environment.deliverDue();
    expect(await readStates(sent)).toEqual(["1 sending"]);
    environment.line.set("open");
    pass(60);
    await environment.deliverDue();
    pass(60);
    await environment.deliverDue();
    expect(await readStates(sent)).toEqual(["1 accepted"]);
    expect(await readStates(waiting)).toEqual(["1 accepted", "2 refused"]);
    expect(await readInForce(waiting)).toMatchObject({ version: 1 });
    expect(await readRefusals(waiting)).toEqual([{ name: "Game operator", result: "forbidden" }]);
    expect((await operator.read("/achievements")).status).toBe(403);
  });

  it("leads to a higher number after the platform named one", async () => {
    const id = await createItem("Poncho");
    const caller = createCaller(environment.platform.url, environment.proofs);
    await caller.publish("achievement", id, 7, { name: "Of a lost backup", rarity: "rare" });
    const outdated = readPublication(await mara.publish("achievements", id, 1));
    expect(outdated).toMatchObject({ state: "outdated", currentVersion: 7 });
    expect(await rename(id, 1, "New poncho")).toBe(8);
    expect(readPublication(await mara.publish("achievements", id, 8)).state).toBe("accepted");
  });

  // [test:content-management/sc-001#1]
  it("shows its result within 5 seconds in 95 of 100 cases", async () => {
    now = new Date();
    const durations: number[] = [];
    for (let index = 0; index < 100; index += 1) {
      const id = await createItem(`Item ${index}`);
      const start = performance.now();
      const { state } = readPublication(await mara.publish("achievements", id, 1));
      durations.push(state === "accepted" ? performance.now() - start : Number.POSITIVE_INFINITY);
    }
    expect(durations.toSorted((a, b) => a - b)[94]).toBeLessThan(5000);
  });
});
