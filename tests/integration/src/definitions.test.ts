import {
  applyShippedDefinitions,
  type DefinitionKind,
  settingsKind,
  siteSettings,
} from "@knit-arcade/api/administration";
import { SETTINGS_ID } from "@knit-arcade/contracts";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { pino } from "pino";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createCaller,
  createProofs,
  createThingKind,
  createThings,
  newId,
  readAudit,
  readError,
  readThings,
  startPlatform,
} from "./platform-stand-ins.ts";

const inForceSchema = z.object({
  entries: z.array(z.object({ id: z.string(), version: z.number(), document: z.json() })),
  next: z.string().nullable(),
});

let now = new Date();
const proofs = createProofs(() => now);
let postgres: Awaited<ReturnType<typeof startPostgres>>;
let platform: Awaited<ReturnType<typeof startPlatform>>;
let caller: ReturnType<typeof createCaller>;

/** A kind that cannot be withdrawn. */
const track: DefinitionKind = createThingKind({ kind: "level-track", withdrawable: false });
const start = (...kinds: DefinitionKind[]) =>
  startPlatform({ databaseUrl: postgres.getConnectionUri(), kinds, proofs, clock: () => now });

beforeAll(async () => {
  postgres = await startPostgres();
  await migrate(postgres.getConnectionUri());
  platform = await start(createThingKind(), track);
  await createThings(platform.database);
  caller = createCaller(platform.url, proofs);
});
beforeEach(async () => {
  now = new Date();
  await sql`truncate platform.definition, public.thing`.execute(platform.database);
  await sql`alter table platform.admin_audit_entry disable trigger user`.execute(platform.database);
  await sql`delete from platform.admin_audit_entry`.execute(platform.database);
  await sql`alter table platform.admin_audit_entry enable trigger user`.execute(platform.database);
});
afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await postgres.stop();
});

const otter = { name: "Otter", rarity: "common" };
const badger = { name: "Badger", rarity: "rare" };
const readResults = async () =>
  (await readAudit(platform.database)).map(({ action, result }) => [action, result]);
const readInForce = async (path: string) =>
  inForceSchema.parse((await caller.send("GET", `/internal/v1/definitions/${path}`)).body);

// [test:content-management/fr-010#1]
it("accepts only a higher version, and names the one in force for every other", async () => {
  const id = newId();
  expect((await caller.publish("achievement", id, 4, otter)).status).toBe(200);

  const lower = await caller.publish("achievement", id, 3, badger);
  expect(lower.status).toBe(409);
  expect(readError(lower.body)).toMatchObject({
    code: "version_outdated",
    details: { currentVersion: 4 },
  });
  const other = await caller.publish("achievement", id, 4, badger);
  expect(other.status).toBe(409);
  expect(readError(other.body)).toMatchObject({
    code: "idempotency_conflict",
    details: { currentVersion: 4 },
  });
  expect(await readThings(platform.database)).toEqual(["Otter"]);

  expect((await caller.publish("achievement", id.toUpperCase(), 9, badger)).status).toBe(200);
  expect(await readThings(platform.database)).toEqual(["Badger"]);
  expect(await readResults()).toEqual([
    ["definition.publish", "done"],
    ["definition.publish", "version_outdated"],
    ["definition.publish", "idempotency_conflict"],
    ["definition.publish", "done"],
  ]);
});

// [test:content-management/fr-010-repeated#1]
it("gives a repeated version the first answer, whatever the order of the fields, and changes nothing", async () => {
  const id = newId();
  const first = await caller.publish("achievement", id, 4, otter);
  expect(first.headers.get("idempotent-replay")).toBeNull();
  now = new Date(now.getTime() + 5000);

  const second = await caller.publish("achievement", id, 4, { rarity: "common", name: "Otter" });
  expect(second.status).toBe(200);
  expect(second.body).toEqual(first.body);
  expect(second.headers.get("idempotent-replay")).toBe("true");
  expect(await readResults()).toEqual([["definition.publish", "done"]]);
});

describe("Two requests at once", () => {
  it("have one effect if they are the same", async () => {
    const id = newId();
    const answers = await Promise.all(
      Array.from({ length: 5 }, () => caller.publish("achievement", id, 1, otter)),
    );
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
    const replays = answers.filter(({ headers }) => headers.has("idempotent-replay"));
    expect(replays).toHaveLength(4);
    expect(await readResults()).toEqual([["definition.publish", "done"]]);
  });

  it("wait for each other, so that the higher version is in force at the end", async () => {
    const id = newId();
    // Holds the first request between its check and its end.
    const held = Promise.withResolvers<undefined>();
    const reached = Promise.withResolvers<undefined>();
    const slow = createThingKind({
      async applyDefinition(tx, definition) {
        if (definition.version === 1) {
          reached.resolve(undefined);
          await held.promise;
        }
        return createThingKind().applyDefinition(tx, definition);
      },
    });
    await using other = await start(slow);
    const slowCaller = createCaller(other.url, proofs);
    const first = slowCaller.publish("achievement", id, 1, otter);
    await reached.promise;
    const second = slowCaller.publish("achievement", id, 2, badger);
    await expect
      .poll(async () => {
        const { rows } = await sql`
          select from pg_locks where locktype = 'advisory' and not granted`.execute(
          platform.database,
        );
        return rows.length;
      })
      .toBe(1);
    held.resolve(undefined);
    expect([(await first).status, (await second).status]).toEqual([200, 200]);
    expect(await readThings(platform.database)).toEqual(["Badger"]);
  });
});

describe("A refused version", () => {
  it("leaves nothing of its module behind, names all reasons, and may be sent again", async () => {
    const id = newId();
    const refused = await caller.publish("achievement", id, 1, { name: "Taken", rarity: "rare" });
    expect(refused.status).toBe(422);
    expect(readError(refused.body)).toMatchObject({
      code: "definition_refused",
      details: { reasons: [{ field: "name", code: "not_unique" }] },
    });
    expect(await readThings(platform.database)).toEqual([]);

    expect((await caller.publish("achievement", id, 1, otter)).status).toBe(200);
    expect(await readResults()).toEqual([
      ["definition.publish", "definition_refused"],
      ["definition.publish", "done"],
    ]);
  });

  it("leaves the version before in force", async () => {
    const id = newId();
    await caller.publish("achievement", id, 1, otter);
    const refused = await caller.publish("achievement", id, 2, {
      name: "",
      rarity: "epic",
      price: 5,
    });
    expect(readError(refused.body).details).toMatchObject({
      reasons: [
        { field: "name", code: "too_short" },
        { field: "rarity", code: "not_in_list" },
        { field: "price", code: "unknown_field" },
      ],
    });
    expect(await readInForce(`achievement?id=${id}`)).toMatchObject({
      entries: [{ version: 1, document: otter }],
    });
    expect(await readThings(platform.database)).toEqual(["Otter"]);
  });
});

describe("A withdrawal", () => {
  it("is a version of its own", async () => {
    const id = newId();
    await caller.publish("achievement", id, 1, otter);
    expect((await caller.publish("achievement", id, 1, null)).status).toBe(409);
    expect((await caller.publish("achievement", id, 2, null)).status).toBe(200);
    expect(await readThings(platform.database)).toEqual([]);
    expect(await readInForce(`achievement?id=${id}`)).toMatchObject({
      entries: [{ version: 2, document: null }],
    });
    const actions = (await readAudit(platform.database)).map(({ action }) => action);
    expect(actions).toEqual(["definition.publish", "definition.withdraw", "definition.withdraw"]);
  });

  it("is refused for a kind that has none, before its module is asked", async () => {
    const id = newId();
    await caller.publish("level-track", id, 1, otter);
    const refused = await caller.publish("level-track", id, 2, null);
    expect(refused.status).toBe(422);
    expect(readError(refused.body).details).toMatchObject({
      reasons: [{ field: "", code: "withdrawal_not_possible" }],
    });
    expect(await readThings(platform.database)).toEqual(["Otter"]);
  });
});

describe("The permission", () => {
  const id = newId();
  const publish = `/internal/v1/definitions/achievement/${id}/versions/1`;

  it("to publish the kind is needed, and its lack is in the audit", async () => {
    const editor = createCaller(platform.url, proofs, ["rewards.edit", "catalog.publish"]);
    const refused = await editor.send("PUT", publish, { document: otter });
    expect(refused.status).toBe(403);
    expect(readError(refused.body)).toMatchObject({
      code: "forbidden",
      details: { permission: "rewards.publish" },
    });
    expect(await readThings(platform.database)).toEqual([]);
    expect(await readAudit(platform.database)).toMatchObject([
      {
        action: "definition.publish",
        target_id: id,
        result: "forbidden",
        administrator_name: "Mara",
      },
    ]);
  });

  it.each([
    ["rewards.edit", 200],
    ["rewards.publish", 200],
    ["content.publish", 403],
  ] as const)("%s to read what is in force is answered with %i", async (permission, status) => {
    const reader = createCaller(platform.url, proofs, [permission]);
    expect((await reader.send("GET", "/internal/v1/definitions/achievement")).status).toBe(status);
  });
});

it.each([
  ["an unknown kind", "definitions/hat/ID/versions/1", { document: null }],
  ["a kind on the path of others", "content/achievement/ID/versions/1", { document: null }],
  ["a wrong identifier", "definitions/achievement/7/versions/1", { document: null }],
  ["version 0", "definitions/achievement/ID/versions/0", { document: null }],
  [
    "a version that is too high",
    "definitions/achievement/ID/versions/2147483648",
    { document: null },
  ],
  ["no document", "definitions/achievement/ID/versions/1", {}],
  ["another field", "definitions/achievement/ID/versions/1", { document: null, force: true }],
  [
    "a character that cannot be stored",
    "definitions/achievement/ID/versions/1",
    { document: "\0" },
  ],
  [
    "more than 256 KB",
    "definitions/achievement/ID/versions/1",
    { document: "x".repeat(256 * 1024) },
  ],
])("refuses a request with %s", async (_, path, body) => {
  const answer = await caller.send("PUT", `/internal/v1/${path.replace("ID", newId())}`, body);
  expect(answer.status).toBe(400);
  expect(readError(answer.body).code).toBe("invalid_request");
  expect(await readInForce("achievement")).toEqual({ entries: [], next: null });
});

it("lists what is in force 50 at a time", async () => {
  const ids = Array.from({ length: 51 }, newId).toSorted();
  await Promise.all(ids.map((id) => caller.publish("achievement", id, 1, otter)));
  const first = await readInForce("achievement");
  expect(first.entries.map(({ id }) => id)).toEqual(ids.slice(0, 50));
  const second = await readInForce(`achievement?after=${first.next}`);
  expect(second).toMatchObject({ entries: [{ id: ids[50] }], next: null });
  expect((await readInForce(`achievement?id=${newId()}`)).entries).toEqual([]);
});

const previewPath = (kind: string) => `/internal/v1/content/${kind}/${newId()}/previews`;

describe("Previews", () => {
  const banner = createThingKind({
    kind: "banner",
    createPreview: (_tx, { document }) =>
      Promise.resolve(
        document.name === "Taken"
          ? { status: "refused", reasons: [{ field: "name", code: "not_unique", message: "No" }] }
          : { status: "created", url: "https://example.com/preview", expiresAt: now },
      ),
  });

  it("show a draft and change nothing", async () => {
    await using other = await start(banner, createThingKind({ kind: "page" }));
    const { send } = createCaller(other.url, proofs, ["content.edit"]);
    const created = await send("POST", previewPath("banner"), { version: 7, document: otter });
    expect(created).toMatchObject({
      status: 201,
      body: { url: "https://example.com/preview", expiresAt: now.toISOString() },
    });
    for (const name of ["", "Taken"]) {
      const document = { ...otter, name };
      expect((await send("POST", previewPath("banner"), { version: 7, document })).status).toBe(
        422,
      );
    }
    expect((await send("POST", previewPath("page"), { version: 7, document: otter })).status).toBe(
      404,
    );
    expect(
      (await send("POST", previewPath("achievement"), { version: 7, document: otter })).status,
    ).toBe(404);
    expect(await readResults()).toEqual([
      ["preview.create", "done"],
      ["preview.create", "definition_refused"],
      ["preview.create", "definition_refused"],
    ]);
    expect((await send("GET", "/internal/v1/content/banner")).body).toEqual({
      entries: [],
      next: null,
    });
  });

  it("need the permission to edit content", async () => {
    await using other = await start(banner);
    const { send } = createCaller(other.url, proofs, ["content.publish"]);
    expect(
      (await send("POST", previewPath("banner"), { version: 1, document: otter })).status,
    ).toBe(403);
  });
});

/** Returns what a start of the API writes to its log about shipped definitions. */
const apply = (...kinds: DefinitionKind[]) => {
  const lines: string[] = [];
  const logger = pino({ level: "error" }, { write: (line: string) => lines.push(line) });
  const options = { database: platform.database, clock: () => now, logger };
  return applyShippedDefinitions(options, kinds).then(() => lines);
};

describe("Shipped definitions", () => {
  const ids = [newId(), newId(), newId()] as const;
  const [first, taken, broken] = ids;
  const kind = createThingKind({
    shipped: [
      { id: taken, document: { name: "Taken", rarity: "rare" } },
      { id: broken, document: { name: "Broken" } },
      { id: first, document: otter },
    ],
  });
  it("are applied at the start, except for refused ones, which stop neither the start nor the others", async () => {
    const lines = await apply(kind);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("not_unique");
    expect(lines[1]).toContain("required");
    expect(await readInForce("achievement")).toMatchObject({
      entries: [{ id: first, version: 1, document: otter }],
    });
    expect(await readThings(platform.database)).toEqual(["Otter"]);
  });

  it("never replace what is in force, and a refused one is tried again", async () => {
    await caller.publish("achievement", first, 7, badger);
    await apply(kind);
    expect(await apply(kind)).toHaveLength(2);
    expect(await readInForce("achievement")).toMatchObject({ entries: [{ version: 7 }] });
  });

  it("come in the order that their references need, and a failure does not stop the others", async () => {
    const order: string[] = [];
    const recorded = (name: "season" | "game" | "level-track" | "item") =>
      createThingKind({
        kind: name,
        shipped: [{ id: newId(), document: otter }],
        applyDefinition: () => {
          order.push(name);
          if (name === "level-track") return Promise.reject(new Error("defect"));
          return Promise.resolve({ status: "accepted" });
        },
      });
    const lines = await apply(
      ...(["season", "game", "level-track", "item"] as const).map(recorded),
    );
    expect(order).toEqual(["item", "level-track", "game", "season"]);
    expect(lines).toHaveLength(1);
  });
});

it("accepts the settings only under their identifier", async () => {
  await using other = await start(settingsKind);
  const read = () => other.database.transaction().execute(siteSettings);
  const { publish } = createCaller(other.url, proofs);
  expect(await read()).toEqual({ contactEmail: null, sharePicture: null, notice: null });

  const notice = { en: "  Maintenance tonight  " };
  const refused = await publish("settings", newId(), 1, { notice });
  expect(readError(refused.body).details).toMatchObject({ reasons: [{ code: "not_unique" }] });

  expect((await publish("settings", SETTINGS_ID, 1, { notice })).status).toBe(200);
  expect(await read()).toEqual({
    contactEmail: null,
    sharePicture: null,
    notice: { en: "Maintenance tonight" },
  });
  const wrong = { notice: { en: "x".repeat(201), de: "Hallo" }, multiplier: 2 };
  const reasons = readError((await publish("settings", SETTINGS_ID, 2, wrong)).body).details;
  expect(reasons).toMatchObject({
    reasons: [
      { field: "notice.en", code: "too_long" },
      { field: "notice.de", code: "unknown_field" },
      { field: "multiplier", code: "unknown_field" },
    ],
  });
});
