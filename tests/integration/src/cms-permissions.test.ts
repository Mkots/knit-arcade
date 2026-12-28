import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import {
  DEFINITION_KINDS,
  isDefinitionKind,
  type Permission,
  PERMISSIONS,
} from "@knit-arcade/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";
import { z } from "zod";

import {
  createPng,
  type Environment,
  type Person,
  readCmsAudit,
  readId,
  readSaved,
  startEnvironment,
  upload,
} from "./cms-support.ts";
import { createCaller, createThingKind, createThings } from "./platform-stand-ins.ts";

let environment: Environment;
let mara: Person;

const refuse = () => Promise.resolve({ status: "refused", code: "not_found" } as const);

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: Object.keys(DEFINITION_KINDS)
      .filter(isDefinitionKind)
      .map((kind) => createThingKind({ kind })),
    operations: { transactionsForAdmin: refuse, sessionsForAdmin: refuse },
  });
  await createThings(environment.platform.database);
  mara = await environment.signIn("Owner", "Mara");
});
afterAll(async () => environment[Symbol.asyncDispose]());

const SPECIFICATION = new URL("../../../specs/023-content-management/spec.md", import.meta.url);

/** The table of the specification: what each start role may do. */
async function readTable(): Promise<Map<string, readonly string[]>> {
  const lines = (await readFile(SPECIFICATION, "utf8")).split("\n");
  const rows = lines.map((line) => line.split("|").map((cell) => cell.trim()));
  const [, , , ...roles] = rows.find(([, first]) => first === "Permission") ?? [];
  const permissions = rows.filter(([, first]) => /^`[a-z]+\.[a-z]+`$/.test(first ?? ""));
  return new Map(
    roles
      .filter((role) => role !== "")
      .map((role, index) => [
        role,
        permissions
          .filter((cells) => cells[index + 3] === "yes")
          .map(([, name = ""]) => name.replaceAll("`", "")),
      ]),
  );
}

interface Action {
  readonly name: string;
  readonly needs: Permission;
  /** Only the search by email address needs a second one. */
  readonly also?: Permission;
  readonly send: (person: Person) => Promise<{ readonly status: number }>;
}

const unknown = randomUUID();
/** Requests that fail for everybody, after the permission was checked. */
const onDocuments = (slug: string, edit: Permission, publish: Permission): Action[] => [
  {
    name: `save ${slug}`,
    needs: edit,
    send: async (person) => person.save(slug, unknown, { version: 1 }),
  },
  {
    name: `save a draft of ${slug}`,
    needs: edit,
    send: async (person) =>
      person.write("POST", `/${slug}/${unknown}/draft`, { version: 1, document: {} }),
  },
  ...["publish", "schedule"].map((action) => ({
    name: `${action} ${slug}`,
    needs: publish,
    send: async (person: Person) =>
      person.write("POST", `/${slug}/${unknown}/${action}`, { version: 1 }),
  })),
  {
    name: `cancel ${slug}`,
    needs: publish,
    send: async (person) =>
      person.write("POST", `/${slug}/${unknown}/cancel`, { publication: unknown }),
  },
  {
    name: `take over ${slug}`,
    needs: edit,
    send: async (person) => person.write("POST", `/${slug}/take-over`, {}),
  },
];
const onAdministrators = (action: string): Action => ({
  name: `${action} an administrator`,
  needs: "administrators.manage",
  send: async (person) => person.write("POST", `/administrators/${unknown}/${action}`),
});

interface Direct {
  readonly name: string;
  readonly needs: Permission;
  readonly also?: Permission;
}

type Answered = Promise<{ readonly status: number }>;

/** The same requests at the CMS and at the listener of the platform, which also fail for everybody. */
function onPlatform<Sender>(
  get: (sender: Sender, path: string) => Answered,
  command: (sender: Sender, path: string, body: object) => Answered,
): (Direct & { readonly send: (sender: Sender) => Answered })[] {
  const search = (value: object) => async (sender: Sender) =>
    command(sender, "/players/search", value);
  const ask = (path: string) => async (sender: Sender) => get(sender, path);
  const send = (path: string) => async (sender: Sender) => command(sender, path, {});
  const player = `/players/${unknown}`;
  return [
    {
      name: "find a player",
      needs: "players.read",
      send: search({ by: "nickname", value: "Nobody" }),
    },
    {
      name: "find a player by email address",
      needs: "players.read",
      also: "players.email",
      send: search({ by: "email", value: "nobody@knit-arcade.test" }),
    },
    { name: "read transactions", needs: "wallets.read", send: ask(`${player}/transactions`) },
    { name: "read sessions", needs: "sessions.read", send: ask(`${player}/sessions`) },
    { name: "read the audit of the platform", needs: "audit.read", send: ask("/audit") },
    { name: "block", needs: "players.block", send: send(`${player}/block`) },
    { name: "unblock", needs: "players.block", send: send(`${player}/unblock`) },
    { name: "adjust a balance", needs: "wallets.adjust", send: send(`${player}/adjustments`) },
    {
      name: "cancel a tournament",
      needs: "tournaments.cancel",
      send: send(`/tournaments/${unknown}/cancel`),
    },
    { name: "change a switch", needs: "switches.change", send: send("/switches/shop") },
  ];
}

const actions: readonly Action[] = [
  ...onDocuments("settings", "content.edit", "content.publish"),
  ...onDocuments("games", "catalog.edit", "catalog.publish"),
  ...onDocuments("game-categories", "catalog.edit", "catalog.publish"),
  ...onDocuments("items", "rewards.edit", "rewards.publish"),
  ...onDocuments("achievements", "rewards.edit", "rewards.publish"),
  ...onDocuments("tournaments", "tournaments.edit", "tournaments.publish"),
  {
    name: "withdraw achievements",
    needs: "rewards.publish",
    send: async (person) =>
      person.write("POST", `/achievements/${unknown}/withdraw`, { version: 1 }),
  },
  {
    name: "upload a picture",
    needs: "content.edit",
    send: async (person) => person.write("POST", "/pictures", {}),
  },
  {
    name: "delete a picture",
    needs: "content.edit",
    send: async (person) => person.write("DELETE", `/pictures/${unknown}`),
  },
  {
    name: "read the audit",
    needs: "audit.read",
    send: async (person) => person.read("/audit-entries"),
  },
  {
    name: "invite",
    needs: "administrators.manage",
    send: async (person) => person.write("POST", "/administrators/invite", {}),
  },
  ...["link", "deactivate", "reactivate"].map(onAdministrators),
  {
    name: "change an administrator",
    needs: "administrators.manage",
    send: async (person) => person.save("administrators", unknown, { name: "Eve" }),
  },
  {
    name: "create a role",
    needs: "roles.manage",
    send: async (person) => person.create("roles", {}),
  },
  {
    name: "change a role",
    needs: "roles.manage",
    send: async (person) => person.save("roles", unknown, { name: "Eve" }),
  },
  {
    name: "delete a role",
    needs: "roles.manage",
    send: async (person) => person.write("DELETE", `/roles/${unknown}`),
  },
  ...onPlatform<Person>(
    async (person, path) => person.read(`/platform${path}`),
    async (person, path, body) => person.command(path, body),
  ),
];

type Caller = ReturnType<typeof createCaller>;
/** What the platform itself refuses, whatever the CMS would send. */
const directActions = [
  ...Object.entries(DEFINITION_KINDS).map(([kind, { path, publish }]) => ({
    name: `publish ${kind}`,
    needs: publish,
    send: async (caller: Caller) =>
      caller.send("PUT", `/internal/v1/${path}/${kind}/${unknown}/versions/1`, { document: {} }),
  })),
  ...onPlatform<Caller>(
    async (caller, path) => caller.send("GET", `/internal/v1/admin${path}`),
    async (caller, path, body) =>
      caller.send("POST", `/internal/v1/admin${path}`, body, randomUUID()),
  ),
];

async function findAllowed<Sender>(
  sender: Sender,
  all: readonly (Direct & { readonly send: (sender: Sender) => Answered })[],
): Promise<string[]> {
  const allowed: string[] = [];
  /* oxlint-disable-next-line eslint/no-await-in-loop -- a failure names one action */
  for (const { name, send } of all) if ((await send(sender)).status !== 403) allowed.push(name);
  return allowed;
}
const expectAllowed = (permissions: readonly string[], all: readonly Direct[] = actions) =>
  all
    .filter(
      ({ needs, also }) =>
        permissions.includes(needs) && (also === undefined || permissions.includes(also)),
    )
    .map(({ name }) => name);
const callAs = (permissions: readonly Permission[]) =>
  createCaller(environment.platform.url, environment.proofs, permissions);

// [test:content-management/sc-003#1]
it("gives each start role what the table of the specification says", async () => {
  const table = await readTable();
  expect(table.get("Owner")).toEqual(PERMISSIONS);
  expect(table.size).toBe(5);
  for (const [role, permissions] of table) {
    const person = await environment.signIn(role, `Some ${role}`);
    expect(await findAllowed(person, actions), role).toEqual(expectAllowed(permissions));
    const direct = callAs(PERMISSIONS.filter((permission) => permissions.includes(permission)));
    expect(await findAllowed(direct, directActions), role).toEqual(
      expectAllowed(permissions, directActions),
    );
    expect((await person.read("/achievements")).status, role).toBe(200);
  }
});

// [test:content-management/fr-004#1]
it("needs exactly the permission of the table for each action, and knows no other", async () => {
  const needed = actions.flatMap(({ needs, also }) => (also === undefined ? [needs] : [also]));
  expect(new Set(needed)).toEqual(new Set(PERMISSIONS));
  const id = readId(await mara.create("roles", { name: "Probe", permissions: [] }));
  const eve = await environment.signIn("Probe", "Eve");
  for (const permission of PERMISSIONS) {
    expect((await mara.save("roles", id, { permissions: [permission] })).status).toBe(200);
    expect(await findAllowed(eve, actions), permission).toEqual(expectAllowed([permission]));
    expect(await findAllowed(callAs([permission]), directActions), permission).toEqual(
      expectAllowed([permission], directActions),
    );
  }
  expect((await mara.save("roles", id, { permissions: ["everything"] })).status).toBe(400);
  expect(await findAllowed(callAs([]), directActions)).toEqual([]);
});

const endpointSchema = z.object({ path: z.string(), method: z.string() });

const readEndpoints = (prefix: string, found: unknown, id: string) =>
  z
    .array(endpointSchema)
    .parse(found === false ? [] : found)
    .map(({ path, method }) => ({
      name: `${method} ${prefix}${path}`,
      method: method.toUpperCase(),
      path: `${prefix}${path}`.replaceAll(/:[a-z]+\??/gi, id),
    }));

/** Every address of the CMS except the one to sign out, also those that Payload adds, for a record that exists. */
async function listEndpoints() {
  const { payload } = environment;
  const ofCollections = payload.config.collections.map(async ({ slug, endpoints }) => {
    const { docs } = await payload.find({ overrideAccess: true, collection: slug, limit: 1 });
    return readEndpoints(`/${slug}`, endpoints, String(docs[0]?.id ?? unknown));
  });
  const found = [
    ...readEndpoints("", payload.config.endpoints, unknown),
    ...(await Promise.all(ofCollections)).flat(),
  ];
  // The person has to stay signed in for all others.
  return found.filter(({ path }) => !path.endsWith("/logout"));
}

/** Sends something to each address, and names those that did not refuse it. */
async function findOpen(cookie: string): Promise<string[]> {
  const open: string[] = [];
  /* oxlint-disable eslint/no-await-in-loop -- one after the other, so that a failure names its address */
  for (const { name, method, path } of await listEndpoints()) {
    // Without a condition, Payload refuses to change many records before it looks at the permission.
    const { status } = await environment.send(`${path}?where[id][exists]=true`, {
      method,
      cookie,
      ...(method === "GET" ? {} : { body: { name: "Changed" } }),
    });
    if (status < 400) open.push(name);
  }
  /* oxlint-enable eslint/no-await-in-loop */
  return open;
}

/** These answer who is signed in, which is nobody, and what they may do, which is nothing. */
const answersForAll = (name: string) =>
  /^(get \/access|get \/administrators\/(init|me)|post \/[a-z-]+\/access\/:id\?)$/.test(name);
/** Settings of the panel, such as the width of a column. Everybody has their own. */
const isPreference = (name: string) => name.includes(" /payload-preferences/");

it("has no address that does more without a permission than show documents", async () => {
  readSaved(await mara.create("achievements", { title: "Cap" }));
  readSaved(await mara.create("settings", {}));
  readId(await upload(mara, createPng(2, 2), { alt: "A cap" }));
  await mara.create("roles", { name: "Nothing", permissions: [] });
  const noah = await environment.signIn("Nothing", "Noah");
  const before = await readCmsAudit(mara);

  const forGuests = await findOpen("");
  expect(forGuests.filter((name) => !isPreference(name) && !answersForAll(name))).toEqual([]);
  const documents = [
    "games",
    "game-categories",
    "items",
    "banners",
    "promotions",
    "pages",
    "calendars",
    "seasons",
    "level-tracks",
    "quest-templates",
    "settings",
    "achievements",
    "tournaments",
    "pictures",
    "publications",
  ];
  const reading = documents.flatMap((slug) => [
    `get /${slug}/`,
    `get /${slug}/:id`,
    `get /${slug}/:id/draft`,
    `get /${slug}/count`,
    `get /${slug}/versions`,
  ]);
  const own = ["get /administrators/", "get /administrators/:id", "get /administrators/count"];
  const known = new Set([...reading, ...own, "get /document-kinds", "get /platform/switches"]);
  const open = await findOpen(noah.cookie);
  expect(open).toContain("get /achievements/:id");
  expect(
    open.filter((name) => !isPreference(name) && !answersForAll(name) && !known.has(name)),
  ).toEqual([]);
  expect((await noah.read("/achievements")).status).toBe(200);

  const added = (await readCmsAudit(mara)).slice(before.length);
  expect(added.map(({ action, result }) => `${action} ${result}`)).toEqual([
    "sign-in unknown_address",
    // The commands to players, tournaments and switches.
    ...Array.from({ length: 5 }, () => "command.refused forbidden"),
    "sign-in unknown_address",
  ]);
});
