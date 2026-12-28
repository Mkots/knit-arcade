import { createHash, randomUUID } from "node:crypto";
import { inspect } from "node:util";

import {
  currentTokenSchema,
  issuedTokenSchema,
  revokedTokenSchema,
  TOKEN_PERMISSIONS,
} from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  createPerson,
  createPng,
  type Environment,
  listEndpoints,
  type Person,
  readCmsAudit,
  readId,
  readPublication,
  readPublications,
  readSaved,
  readUploaded,
  startEnvironment,
  thingKind,
  upload,
} from "./cms-support.ts";
import { createThingKind, createThings } from "./platform-stand-ins.ts";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let environment: Environment;
let mara: Person;
let now = new Date();

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: [createThingKind()],
    cmsKinds: [thingKind],
    clock: () => now,
  });
  await createThings(environment.platform.database);
  mara = await environment.signIn("Owner", "Mara");
});
afterAll(async () => environment[Symbol.asyncDispose]());

const pass = (milliseconds: number) => {
  now = new Date(now.getTime() + milliseconds);
};
const after = (milliseconds: number) => new Date(now.getTime() + milliseconds).toISOString();

const askForToken = async (person: Person, body: object) =>
  person.write("POST", "/access-tokens/issue", body);
async function issue(person: Person, permissions: readonly string[], values: object = {}) {
  const answer = await askForToken(person, { name: "Agent", permissions, ...values });
  expect(answer.status, JSON.stringify(answer.body)).toBe(201);
  return issuedTokenSchema.parse(answer.body);
}
const revoke = async (person: Person, id: string) =>
  person.write("POST", `/access-tokens/${id}/revoke`);

/** A program that has only the token. It is no browser, so it names no page and has no cookie. */
const createProgram = ({ token }: { readonly token: string }) =>
  createPerson(
    async (path, options) =>
      environment.send(path, {
        ...options,
        headers: { authorization: `Bearer ${token}`, origin: "" },
      }),
    { id: "", name: "Agent", cookie: "" },
  );
const readCurrent = async (program: Person) => {
  const { status, body } = await program.read("/access-tokens/current");
  return status === 200 ? currentTokenSchema.parse(body).permissions : status;
};

const listedSchema = z.object({
  docs: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      administrator: z.string(),
      permissions: z.array(z.string()),
      createdAt: z.string(),
      expiresAt: z.string(),
      lastUsedAt: z.string().nullable(),
      revokedAt: z.string().nullable(),
    }),
  ),
});
/** The tokens that somebody sees. */
const readTokens = async (person: Person) => {
  const { status, body } = await person.read(
    "/access-tokens?depth=0&pagination=false&sort=createdAt",
  );
  expect(status).toBe(200);
  return listedSchema.parse(body).docs;
};
const findToken = async (person: Person, id: string) =>
  (await readTokens(person)).find((token) => token.id === id);

/** A person whose role can be changed without an effect on others. */
async function signInWith(name: string, permissions: readonly string[]) {
  const role = readId(await mara.create("roles", { name: `Role of ${name}`, permissions }));
  const person = await environment.signIn(`Role of ${name}`, name);
  return {
    person,
    allow: async (changed: readonly string[]) =>
      expect((await mara.save("roles", role, { permissions: changed })).status).toBe(200),
  };
}
const createThing = async (name: string) =>
  readSaved(await mara.create("things", { name, rarity: "common" })).id;

/** Everything that the database keeps about tokens and in the audit. */
async function readStored(): Promise<string> {
  const { rows } = await environment.payload.db.pool.query(`
    select row_to_json(token)::text as content from cms.access_tokens token
    union all select row_to_json(entry)::text from cms.audit_entries entry`);
  return JSON.stringify(rows);
}
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

describe("creating a token", () => {
  // [test:cms-cli/fr-001#1]
  it("answers once with a random value, and only keeps its hash", async () => {
    const first = await issue(mara, ["content.edit", "content.publish"]);
    const second = await issue(mara, ["content.edit"], { days: 7 });
    // 43 characters of 6 bits hold 256 random ones.
    for (const { token } of [first, second]) expect(token).toMatch(/^knitcms_[\w-]{43}$/);
    expect(first.token).not.toBe(second.token);
    expect([first.expiresAt, second.expiresAt]).toEqual([after(30 * DAY), after(7 * DAY)]);
    expect(await readCurrent(createProgram(first))).toEqual(["content.edit", "content.publish"]);
    expect(await readCurrent(createProgram(second))).toEqual(["content.edit"]);

    const stored = await readStored();
    expect(stored).not.toContain(first.token);
    expect(stored).toContain(hash(first.token));
    const listed = JSON.stringify((await mara.read("/access-tokens")).body);
    expect(listed).toContain(first.id);
    expect(listed).not.toContain(first.token);
    expect(listed).not.toContain(hash(first.token));
  });

  // [test:cms-cli/fr-001-limits#1]
  it("refuses other names, lifetimes and permissions, and what the person may not do", async () => {
    const editor = await environment.signIn("Editor");
    const valid = { name: "n".repeat(80), days: 90, permissions: ["content.edit"] };
    const wrong = [
      { name: "" },
      { name: "   " },
      { name: "n".repeat(81) },
      { days: 0 },
      { days: 91 },
      { days: 1.5 },
      { days: "30" },
      { permissions: [] },
      { permissions: undefined },
      { permissions: ["content.edit", "audit.read"] },
      { permissions: ["tournaments.cancel"] },
      { administrator: mara.id },
    ];
    for (const change of wrong) {
      const { status } = await askForToken(editor, { ...valid, ...change });
      expect(status, JSON.stringify(change)).toBe(400);
    }
    const foreign = { ...valid, permissions: ["content.edit", "catalog.publish"] };
    expect((await askForToken(editor, foreign)).status).toBe(403);
    const guest = await environment.send("/access-tokens/issue", { method: "POST", body: valid });
    expect(guest.status).toBe(403);
    expect(await readTokens(editor)).toEqual([]);

    const longest = await issue(editor, ["content.edit"], valid);
    const shortest = await issue(editor, ["content.edit"], { name: "n", days: 1 });
    expect([longest.expiresAt, shortest.expiresAt]).toEqual([after(90 * DAY), after(DAY)]);
  });
});

describe("the rights of a token", () => {
  // [test:cms-cli/fr-002#1]
  it("are those that the token and its owner have at this moment", async () => {
    const id = await createThing("Scarf");
    const { person, allow } = await signInWith("Rita", ["rewards.edit", "rewards.publish"]);
    const drafts = createProgram(await issue(person, ["rewards.edit"]));
    const both = createProgram(await issue(person, ["rewards.edit", "rewards.publish"]));

    expect(await readCurrent(drafts)).toEqual(["rewards.edit"]);
    expect((await drafts.write("POST", "/things/take-over")).status).toBe(200);
    expect((await drafts.publish("things", id, 1)).status).toBe(403);
    expect((await upload(both, createPng(2, 2), { alt: "A cap" })).status).toBe(403);
    expect(readPublication(await both.publish("things", id, 1)).state).toBe("accepted");

    await allow(["rewards.edit", "content.edit"]);
    // Neither what the owner lost nor what they got is a right of the token.
    expect(await readCurrent(both)).toEqual(["rewards.edit"]);
    expect((await both.publish("things", id, 1)).status).toBe(403);
    expect((await upload(both, createPng(2, 2), { alt: "A cap" })).status).toBe(403);
    await allow([]);
    expect(await readCurrent(both)).toEqual([]);
    expect((await drafts.write("POST", "/things/take-over")).status).toBe(403);
  });

  it("are only given for the header", async () => {
    const { token } = await issue(mara, ["content.edit"]);
    const path = "/access-tokens/current";
    const ask = async (headers: Record<string, string>, query = "") =>
      (await environment.send(path + query, { headers })).status;
    expect(await ask({ authorization: `Bearer ${token}` })).toBe(200);
    expect(await ask({}, `?token=${token}&access_token=${token}&authorization=${token}`)).toBe(401);
    expect(await ask({ cookie: `payload-token=${token}` })).toBe(401);
    expect(await ask({ "x-api-key": token })).toBe(401);
    for (const value of [token, `JWT ${token}`, `Bearer ${token}x`, `Bearer ${token.slice(0, -1)}`])
      expect(await ask({ authorization: value }), value.replace(token, "…")).toBe(401);
  });
});

describe("the end of a token", () => {
  // [test:cms-cli/fr-003#1]
  it("comes with its expiry, its revocation or the state of its owner", async () => {
    const { person } = await signInWith("Sven", ["content.edit"]);
    const short = await issue(person, ["content.edit"], { days: 1 });
    const long = await issue(person, ["content.edit"], { name: "Long", days: 90 });
    const program = createProgram(short);
    const other = createProgram(long);
    expect(await findToken(person, short.id)).toMatchObject({
      name: "Agent",
      permissions: ["content.edit"],
      expiresAt: short.expiresAt,
      lastUsedAt: null,
      revokedAt: null,
    });

    const firstUse = now.toISOString();
    expect(await readCurrent(program)).toEqual(["content.edit"]);
    expect((await findToken(person, short.id))?.lastUsedAt).toBe(firstUse);
    pass(5 * MINUTE);
    expect(await readCurrent(program)).toEqual(["content.edit"]);
    expect((await findToken(person, short.id))?.lastUsedAt).toBe(now.toISOString());
    pass(DAY - 5 * MINUTE - 1);
    expect(await readCurrent(program)).toEqual(["content.edit"]);
    pass(1);
    expect(await readCurrent(program)).toBe(401);
    expect((await program.read("/things")).status).toBe(403);

    expect((await mara.write("POST", `/administrators/${person.id}/deactivate`)).status).toBe(200);
    expect(await readCurrent(other)).toBe(401);
    expect((await mara.write("POST", `/administrators/${person.id}/reactivate`)).status).toBe(200);
    expect(await readCurrent(other)).toEqual(["content.edit"]);

    const revokedAt = now.toISOString();
    expect(revokedTokenSchema.parse((await revoke(mara, long.id)).body)).toEqual({
      id: long.id,
      revokedAt,
      scheduled: 0,
    });
    expect(await readCurrent(other)).toBe(401);
    expect((await other.read("/things")).status).toBe(403);
    pass(MINUTE);
    // Nothing about it changes any more, and nobody can delete it.
    expect(revokedTokenSchema.parse((await revoke(mara, long.id)).body).revokedAt).toBe(revokedAt);
    for (const method of ["PATCH", "DELETE"])
      expect(
        (await mara.write(method, `/access-tokens/${long.id}`, { revokedAt: null })).status,
      ).toBe(403);
    expect((await findToken(mara, long.id))?.revokedAt).toBe(revokedAt);
  });

  // [test:cms-cli/fr-003-others#1]
  it("is decided by the owner, and by those who manage administrators", async () => {
    const { person: tom } = await signInWith("Tom", ["content.edit"]);
    const { person: uma } = await signInWith("Uma", ["content.edit"]);
    const ofTom = await issue(tom, ["content.edit"]);
    const second = await issue(tom, ["content.edit"]);
    const ofUma = await issue(uma, ["content.edit"]);
    expect((await readTokens(tom)).map(({ id }) => id)).toEqual([ofTom.id, second.id]);
    expect((await readTokens(uma)).map(({ id }) => id)).toEqual([ofUma.id]);
    expect((await readTokens(mara)).map(({ id }) => id)).toEqual(
      expect.arrayContaining([ofTom.id, ofUma.id]),
    );

    expect((await revoke(uma, ofTom.id)).status).toBe(404);
    expect((await revoke(uma, randomUUID())).status).toBe(404);
    expect(await readCurrent(createProgram(ofTom))).toEqual(["content.edit"]);
    expect((await revoke(tom, ofTom.id)).status).toBe(200);
    expect((await revoke(mara, second.id)).status).toBe(200);
    for (const token of [ofTom, second]) expect(await readCurrent(createProgram(token))).toBe(401);
    expect(await readCurrent(createProgram(ofUma))).toEqual(["content.edit"]);
  });

  // [test:cms-cli/fr-003-scheduled#1]
  it("leaves scheduled publications, and says how many are still due", async () => {
    const id = await createThing("Mitten");
    const issued = await issue(mara, ["rewards.publish"]);
    const program = createProgram(issued);
    const schedule = async (person: Person, version: number, times: object) => {
      const answer = await person.write("POST", `/things/${id}/schedule`, { version, ...times });
      expect(answer.status).toBe(200);
      return z.object({ version: z.number() }).parse(answer.body).version;
    };
    const times = { publishAt: after(DAY), withdrawAt: after(2 * DAY) };
    const version = await schedule(program, 1, times);
    // One of a person does not count, and one that was sent already neither.
    await schedule(mara, version, { withdrawAt: after(3 * DAY) });
    pass(DAY);
    await environment.deliverDue();

    const countDue = async () =>
      revokedTokenSchema.parse((await revoke(mara, issued.id)).body).scheduled;
    expect(await countDue()).toBe(1);
    pass(DAY);
    // One that is due and has no answer yet is sent again later.
    environment.line.set("silent");
    await environment.deliverDue();
    expect(await countDue()).toBe(1);
    environment.line.set("open");
    pass(60 * MINUTE);
    await environment.deliverDue();
    expect(await countDue()).toBe(0);
    expect((await readPublications(mara, id)).map(({ state }) => state)).toEqual([
      "accepted",
      "accepted",
      "scheduled",
    ]);
  });
});

/** Everything that a token can reach, by the names of the endpoints in the configuration. */
const ofDocuments = [
  "get /",
  "post /draft",
  "post /take-over",
  "get /:id/draft",
  "post /:id/draft",
  "post /:id/publish",
  "post /:id/withdraw",
  "post /:id/schedule",
  "post /:id/cancel",
  "post /:id/preview",
];
const others = [
  "get /access-tokens/current",
  "get /document-kinds",
  "get /document-kinds/:name",
  "get /publications/",
  "get /publications/:id",
  "get /pictures/",
  "post /pictures/",
  "get /pictures/:id",
  "patch /pictures/:id",
  "delete /pictures/:id",
];
const OTHER_COLLECTIONS = new Set([
  "pictures",
  "publications",
  "administrators",
  "access-tokens",
  "roles",
  "audit-entries",
]);

describe("the reach of a token", () => {
  // [test:cms-cli/fr-004#1]
  it("ends at documents, publications, pictures and descriptions, at every address of the CMS", async () => {
    const program = createProgram(await issue(mara, TOKEN_PERMISSIONS));
    readUploaded(await upload(mara, createPng(2, 2), { alt: "A cap" }));
    const documents = environment.payload.config.collections
      .map(({ slug }) => slug)
      .filter((slug) => !OTHER_COLLECTIONS.has(slug) && !slug.startsWith("payload-"));
    const reachable = new Set([
      ...others,
      ...documents.flatMap((slug) => ofDocuments.map((name) => name.replace("/", `/${slug}/`))),
    ]);

    const endpoints = await listEndpoints(environment);
    const reached: string[] = [];
    for (const { name, method, path } of endpoints) {
      const request = { method, ...(method === "GET" ? {} : { body: { name: "Changed" } }) };
      // A description only exists for the name of a kind.
      const existing = name.endsWith("/:name") ? "/document-kinds/things" : path;
      const address = `${existing.replace(/\/$/, "")}?where[id][exists]=true`;
      const guest = await environment.send(address, request);
      const answer = await program.write(method, address, request.body);
      // To an address out of reach, the token makes no difference at all.
      if (
        answer.status !== guest.status ||
        JSON.stringify(answer.body) !== JSON.stringify(guest.body)
      )
        reached.push(name);
    }
    expect(documents).toContain("things");
    expect(reached).toContain("post /things/:id/publish");
    expect(reached.toSorted()).toEqual(
      endpoints
        .map(({ name }) => name)
        .filter((name) => reachable.has(name))
        .toSorted(),
    );
  });

  it("does not depend on how an address is written", async () => {
    const program = createProgram(await issue(mara, TOKEN_PERMISSIONS));
    const role = "/roles?limit=1";
    const paths = [
      role,
      "/pictures/../roles",
      "/pictures/%2e%2e/roles",
      "/pictures/..%2froles",
      "/pictures%2f..%2froles",
      "//roles",
      "/pictures//../../roles",
      "/ROLES",
      "/roles/",
      "/%72oles",
      "/globals/roles",
      "/pictures/count",
      "/things/versions",
      `/administrators/${mara.id}`,
      "/access-tokens",
      "/access-tokens/",
      "/access-tokens/CURRENT/",
      `/access-tokens/${randomUUID()}`,
      "/platform/switches",
      "/platform/audit",
    ];
    for (const path of paths) {
      const { status } = await program.read(path);
      expect([401, 403, 404], `${path} ${status}`).toContain(status);
    }
    const authorization = (await issue(mara, TOKEN_PERMISSIONS)).token;
    for (const path of ["/roles", "/administrators", "/audit-entries", "/access-tokens"]) {
      const { status } = await environment.send(path, {
        method: "POST",
        body: {},
        headers: {
          authorization: `Bearer ${authorization}`,
          "x-payload-http-method-override": "GET",
        },
      });
      expect(status, path).toBe(403);
    }
  });

  it("does not lead from a document to accounts, tokens or the panel", async () => {
    const issued = await issue(mara, TOKEN_PERMISSIONS);
    const program = createProgram(issued);
    const id = await createThing("Sock");
    readPublication(await program.publish("things", id, 1));
    for (const path of ["/things", "/publications"]) {
      const { status, body } = await program.read(`${path}?depth=5&limit=100`);
      expect(status).toBe(200);
      const text = JSON.stringify(body);
      expect(text).toContain(id);
      expect(text).not.toContain("@knit-arcade.test");
      expect(text).not.toContain('"expiresAt"');
    }
    for (const condition of [
      "administrator.email][like]=mara",
      "administrator.roles.name][equals]=Owner",
      "and][0][administrator__roles__name][equals]=Owner",
      "accessToken.name][equals]=Agent",
      "accessToken.hash][like]=a",
    ]) {
      const { status, body } = await program.read(`/publications?where[${condition}`);
      const found = z.object({ totalDocs: z.number() }).safeParse(body).data?.totalDocs ?? 0;
      expect(found, `${condition} ${status}`).toBe(0);
    }
    const filter = JSON.stringify({ "administrator.roles.name": { equals: "Owner" } });
    for (const query of [`where=${encodeURIComponent(filter)}`, "sort=administrator.email"])
      expect((await program.read(`/publications?${query}`)).status, query).toBe(403);
    // The panel asks like this who is signed in.
    const headers = new Headers({ authorization: `Bearer ${issued.token}` });
    expect((await environment.payload.auth({ headers })).user).toBeNull();
  });
});

/** Without an order, because entries of the same moment have none. */
const actionsOf = (entries: readonly { readonly action: string }[]) =>
  entries.map(({ action }) => action).toSorted((a, b) => a.localeCompare(b));

describe("a token in the audit", () => {
  // [test:cms-cli/fr-005#1]
  it("is named at its creation, at its revocation and beside everybody who acts with it", async () => {
    pass(1);
    const start = now.toISOString();
    const issued = await issue(mara, ["rewards.edit", "rewards.publish", "content.edit"]);
    const program = createProgram(issued);
    const id = await createThing("Glove");
    const picture = readUploaded(await upload(program, createPng(2, 2), { alt: "A cap" }));
    await program.write("DELETE", `/pictures/${picture.id}`);
    readPublication(await program.publish("things", id, 1));
    const { version } = readPublication(await program.publish("things", id, 1, "withdraw"));
    const planned = await program.write("POST", `/things/${id}/schedule`, {
      version,
      publishAt: after(DAY),
    });
    const { publications } = z.object({ publications: z.array(z.string()) }).parse(planned.body);
    await program.write("POST", `/things/${id}/cancel`, { publication: publications[0] });
    await revoke(mara, issued.id);

    const { id: tokenId, name, permissions, expiresAt } = issued;
    const entries = await readCmsAudit(mara, `&where[at][greater_than_equal]=${start}`);
    expect(entries.every((entry) => entry.name === "Mara")).toBe(true);
    const isOfToken = ({ details }: (typeof entries)[number]) => "accessToken" in details;
    const [byToken, byPerson] = [
      entries.filter(isOfToken),
      entries.filter((entry) => !isOfToken(entry)),
    ];
    for (const { details } of byToken)
      expect(details["accessToken"]).toEqual({ id: tokenId, name });
    expect(actionsOf(byToken)).toEqual([
      // A withdrawal, and a publication after it, are versions of their own.
      "document.save",
      "document.save",
      "picture.delete",
      "picture.upload",
      "publication.request",
      "publication.request",
      "schedule.cancel",
      "schedule.create",
    ]);
    const requests = byToken.filter(({ action }) => action === "publication.request");
    expect(new Set(requests.map(({ details }) => details["operation"]))).toEqual(
      new Set(["publish", "withdraw"]),
    );
    expect(actionsOf(byPerson)).toEqual(["document.save", "token.create", "token.revoke"]);
    for (const action of ["token.create", "token.revoke"])
      expect(byPerson.find((entry) => entry.action === action)).toMatchObject({
        targetId: tokenId,
        details: { name, permissions, expiresAt },
      });
    const audit = JSON.stringify(entries);
    expect(audit).not.toContain(issued.token);
    expect(audit).not.toContain(hash(issued.token));
  });

  it("is named when a publication is refused later, because its owner lost the right", async () => {
    const id = await createThing("Beanie");
    const { person, allow } = await signInWith("Vera", ["rewards.publish"]);
    const issued = await issue(person, ["rewards.publish"]);
    const times = { version: 1, publishAt: after(DAY) };
    await createProgram(issued).write("POST", `/things/${id}/schedule`, times);
    await allow([]);
    pass(DAY);
    await environment.deliverDue();
    const entries = await readCmsAudit(mara, `&where[targetId][equals]=${id}`);
    expect(entries.at(-1)).toMatchObject({
      action: "schedule.refuse",
      name: "Vera",
      details: { accessToken: { id: issued.id, name: "Agent" } },
    });
  });

  it("is not in the log when the database fails", async () => {
    const { token } = await issue(mara, ["content.edit"]);
    const { payload } = environment;
    const log = vi.spyOn(payload.logger, "error");
    await payload.db.pool.query("alter table cms.access_tokens rename column hash to moved");
    try {
      // Whoever has a valid token must not throw it away.
      expect(await readCurrent(createProgram({ token }))).toBe(503);
      const failed = await askForToken(mara, { name: "Agent", permissions: ["content.edit"] });
      expect(failed.status).toBe(500);
      const lines = inspect(log.mock.calls, { depth: 10 });
      expect(log.mock.calls.length).toBeGreaterThanOrEqual(2);
      expect(lines).not.toContain(token);
      expect(lines).not.toMatch(/[\da-f]{64}/);
    } finally {
      log.mockRestore();
      await payload.db.pool.query("alter table cms.access_tokens rename column moved to hash");
    }
    expect(await readCurrent(createProgram({ token }))).toEqual(["content.edit"]);
  });
});

const countPictures = async () =>
  z.object({ totalDocs: z.number() }).parse((await mara.read("/pictures/count")).body).totalDocs;

describe("the key of an upload", () => {
  it("finds the picture, is used once and never changes", async () => {
    const program = createProgram(await issue(mara, ["content.edit"]));
    const uploadKey = randomUUID();
    const send = async (key: string) =>
      upload(program, createPng(2, 2), { alt: "A cap", uploadKey: key });
    const { id } = readUploaded(await send(uploadKey));
    const find = async (key: string) => {
      const { body } = await program.read(`/pictures?where[uploadKey][equals]=${key}`);
      return z.object({ docs: z.array(z.object({ id: z.string() })) }).parse(body).docs;
    };
    expect(await find(uploadKey)).toMatchObject([{ id }]);

    const count = await countPictures();
    expect((await send(uploadKey)).status).toBe(409);
    expect((await send(uploadKey.toUpperCase())).status).toBe(409);
    expect((await send("not a key")).status).toBe(400);
    const key = randomUUID();
    const together = await Promise.all([send(key), send(key)]);
    expect(together.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(together.every(({ status }) => [201, 400, 409].includes(status))).toBe(true);
    expect(await countPictures()).toBe(count + 1);

    const changed = await program.save("pictures", id, { uploadKey: randomUUID(), alt: "A hat" });
    expect(changed.status).toBe(200);
    expect(await find(uploadKey)).toMatchObject([{ id }]);
  });
});
