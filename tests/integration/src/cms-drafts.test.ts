import { settingsKind, siteSettings } from "@knit-arcade/api/administration";
import { SETTINGS_ID } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  type Environment,
  achievementKind,
  type Person,
  readMessage,
  readPublication,
  readSaved,
  startEnvironment,
} from "./cms-support.ts";
import { createThingKind, createThings } from "./platform-stand-ins.ts";

const versionsSchema = z.object({
  docs: z.array(
    z.object({
      id: z.string(),
      updatedAt: z.string(),
      version: z.object({ version: z.number(), name: z.string().nullish(), savedBy: z.string() }),
    }),
  ),
});

let environment: Environment;
let mara: Person;
let jonas: Person;

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: [settingsKind, createThingKind()],
    cmsKinds: [achievementKind],
  });
  await createThings(environment.platform.database);
  mara = await environment.signIn("Owner", "Mara");
  jonas = await environment.signIn("Editor", "Jonas");
});
afterAll(async () => environment[Symbol.asyncDispose]());

const readVersions = async (id: string) => {
  const query = `where[parent][equals]=${id}&sort=-version.version&limit=200&depth=0`;
  return versionsSchema.parse((await mara.read(`/achievements/versions?${query}`)).body).docs;
};

describe("a draft", () => {
  // [test:content-management/fr-007#1]
  it("gets the next version with its author and time, and players see no difference", async () => {
    const created = readSaved(await mara.create("settings", { notice: "Version one" }));
    expect(created).toMatchObject({ id: SETTINGS_ID, version: 1 });
    expect(readPublication(await mara.publish("settings", SETTINGS_ID, 1)).state).toBe("accepted");

    const saved = await jonas.save("settings", SETTINGS_ID, { version: 1, notice: "Version two" });
    expect(readSaved(saved).version).toBe(2);
    expect(saved.body).toMatchObject({ doc: { savedBy: jonas.id, notice: "Version two" } });
    const seen = await environment.platform.database
      .transaction()
      .execute(async (tx) => siteSettings(tx));
    expect(seen).toMatchObject({ notice: { en: "Version one" } });
  });

  it("can be incomplete, and be saved many times", async () => {
    const { id, version } = readSaved(await jonas.create("achievements", {}));
    expect(version).toBe(1);
    const start = Date.now();
    for (let base = 1; base <= 101; base += 1) {
      const saved = await jonas.save("achievements", id, {
        version: base,
        name: `Name ${base + 1}`,
      });
      expect(readSaved(saved).version).toBe(base + 1);
    }
    const versions = await readVersions(id);
    expect(versions).toHaveLength(100);
    expect(versions[0]?.version).toEqual({ version: 102, name: "Name 102", savedBy: jonas.id });
    expect(versions.at(-1)?.version.version).toBe(3);
    expect(Date.parse(versions[0]?.updatedAt ?? "")).toBeGreaterThanOrEqual(start);
  });

  it("can start from an earlier version, which then is the next one", async () => {
    const { id } = readSaved(await mara.create("achievements", { name: "First" }));
    await mara.save("achievements", id, { version: 1, name: "Second" });
    const first = (await readVersions(id)).find(({ version }) => version.version === 1);

    const restored = await jonas.write("POST", `/achievements/versions/${first?.id}`);
    expect(restored.status).toBe(200);
    const { body } = await mara.read(`/achievements/${id}?depth=0`);
    expect(body).toMatchObject({ version: 3, name: "First", savedBy: jonas.id });
    const versions = (await readVersions(id)).map(({ version }) => version.version);
    expect(versions).toEqual([3, 2, 1]);
  });

  // [test:content-management/fr-008#1]
  it("is not saved on top of an older version", async () => {
    const { id } = readSaved(await mara.create("achievements", { name: "First" }));
    readSaved(await mara.save("achievements", id, { version: 1, name: "Of Mara" }));

    const refused = await jonas.save("achievements", id, { version: 1, name: "Of Jonas" });
    expect(refused.status).toBe(409);
    expect(readMessage(refused)).toMatch(
      /^Mara saved version 2 on \d{4}-\d\d-\d\d \d\d:\d\d UTC\. Your changes are not saved yet\.$/,
    );
    expect((await mara.read(`/achievements/${id}`)).body).toMatchObject({
      version: 2,
      name: "Of Mara",
    });
    expect(await readVersions(id)).toHaveLength(2);
  });

  it("is saved once if several people save at the same moment", async () => {
    const { id } = readSaved(await mara.create("achievements", { name: "First" }));
    const saves = await Promise.all(
      [mara, jonas, mara, jonas].map((person, index) =>
        person.save("achievements", id, { version: 1, name: `Save ${index}` }),
      ),
    );
    expect(saves.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([
      200, 409, 409, 409,
    ]);
    expect(await readVersions(id)).toHaveLength(2);
  });

  it("is not saved without the version it is based on, and never many at once", async () => {
    const { id } = readSaved(await mara.create("achievements", { name: "First" }));
    expect((await mara.save("achievements", id, { name: "Blind" })).status).toBe(400);
    const all = await mara.write("PATCH", `/achievements?where[id][equals]=${id}`, { version: 1 });
    expect(all.status).toBe(400);
    expect((await mara.write("DELETE", `/achievements/${id}`)).status).toBe(403);
    expect((await mara.read(`/achievements/${id}`)).body).toMatchObject({
      version: 1,
      name: "First",
    });
  });

  it("keeps its identifier and version, whatever a request says", async () => {
    const id = "0197f3a0-5c1e-7d42-9a53-0f2f6a1b7c10";
    const created = readSaved(
      await mara.create("achievements", { id, version: 70, name: "Chosen" }),
    );
    expect(created.id).not.toBe(id);
    expect(created.version).toBe(1);
    expect((await mara.create("settings", { id })).status).toBe(409);
  });

  it("needs the permission for its kind, and an administrator to be read", async () => {
    const support = await environment.signIn("Support");
    const { id } = readSaved(await mara.create("achievements", { name: "First" }));
    expect((await support.create("achievements", { name: "No" })).status).toBe(403);
    expect((await support.save("achievements", id, { version: 1, name: "No" })).status).toBe(403);
    expect((await support.read(`/achievements/${id}`)).status).toBe(200);
    expect((await environment.send(`/achievements/${id}`)).status).toBe(403);
    expect((await environment.send("/achievements")).status).toBe(403);
    expect((await environment.send(`/achievements/versions`)).status).toBe(403);
  });
});
