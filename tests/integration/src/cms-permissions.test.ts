import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { type Permission, PERMISSIONS } from "@knit-arcade/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";
import { z } from "zod";

import {
  createPng,
  type Environment,
  itemKind,
  type Person,
  readCmsAudit,
  readId,
  readSaved,
  startEnvironment,
  upload,
} from "./cms-support.ts";

let environment: Environment;
let mara: Person;

beforeAll(async () => {
  environment = await startEnvironment({ platformKinds: [], cmsKinds: [itemKind] });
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

const actions: readonly Action[] = [
  ...onDocuments("settings", "content.edit", "content.publish"),
  ...onDocuments("games", "catalog.edit", "catalog.publish"),
  ...onDocuments("game-categories", "catalog.edit", "catalog.publish"),
  ...onDocuments("items", "rewards.edit", "rewards.publish"),
  {
    name: "withdraw items",
    needs: "rewards.publish",
    send: async (person) => person.write("POST", `/items/${unknown}/withdraw`, { version: 1 }),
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
];

async function findAllowed(person: Person): Promise<string[]> {
  const allowed: string[] = [];
  /* oxlint-disable-next-line eslint/no-await-in-loop -- a failure names one action */
  for (const { name, send } of actions) if ((await send(person)).status !== 403) allowed.push(name);
  return allowed;
}
const expectAllowed = (permissions: readonly string[]) =>
  actions.filter(({ needs }) => permissions.includes(needs)).map(({ name }) => name);

it("gives each start role what the table of the specification says", async () => {
  const table = await readTable();
  expect(table.get("Owner")).toEqual(PERMISSIONS);
  expect(table.size).toBe(5);
  for (const [role, permissions] of table) {
    const person = await environment.signIn(role, `Some ${role}`);
    expect(await findAllowed(person), role).toEqual(expectAllowed(permissions));
    expect((await person.read("/items")).status, role).toBe(200);
  }
});

it("needs exactly one permission for each action, and knows no other", async () => {
  const id = readId(await mara.create("roles", { name: "Probe", permissions: [] }));
  const eve = await environment.signIn("Probe", "Eve");
  for (const permission of PERMISSIONS) {
    expect((await mara.save("roles", id, { permissions: [permission] })).status).toBe(200);
    expect(await findAllowed(eve), permission).toEqual(expectAllowed([permission]));
  }
  expect((await mara.save("roles", id, { permissions: ["everything"] })).status).toBe(400);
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
  readSaved(await mara.create("items", { name: "Cap", rarity: "common" }));
  readSaved(await mara.create("settings", {}));
  readId(await upload(mara, createPng(2, 2), { alt: "A cap" }));
  await mara.create("roles", { name: "Nothing", permissions: [] });
  const noah = await environment.signIn("Nothing", "Noah");
  const before = await readCmsAudit(mara);

  const forGuests = await findOpen("");
  expect(forGuests.filter((name) => !isPreference(name) && !answersForAll(name))).toEqual([]);
  const documents = ["games", "game-categories", "settings", "items", "pictures", "publications"];
  const reading = documents.flatMap((slug) => [
    `get /${slug}/`,
    `get /${slug}/:id`,
    `get /${slug}/count`,
    `get /${slug}/versions`,
  ]);
  const own = ["get /administrators/", "get /administrators/:id", "get /administrators/count"];
  const known = new Set([...reading, ...own]);
  const open = await findOpen(noah.cookie);
  expect(open).toContain("get /items/:id");
  expect(
    open.filter((name) => !isPreference(name) && !answersForAll(name) && !known.has(name)),
  ).toEqual([]);
  expect((await noah.read("/items")).status).toBe(200);

  const added = (await readCmsAudit(mara)).slice(before.length);
  expect(added.map(({ action, result }) => `${action} ${result}`)).toEqual([
    "sign-in unknown_address",
    "sign-in unknown_address",
  ]);
});
