import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  createPerson,
  type Environment,
  followLink,
  logIn,
  type Person,
  readCmsAudit,
  readId,
  readMessage,
  startEnvironment,
} from "./cms-support.ts";

const HOUR = 3_600_000;

let environment: Environment;
let mara: Person;

beforeAll(async () => {
  environment = await startEnvironment({ platformKinds: [] });
  mara = await environment.signIn("Owner", "Mara");
});
afterAll(async () => environment[Symbol.asyncDispose]());

const toEmail = (name: string) => `${name.toLowerCase()}@knit-arcade.test`;
const act = async (person: Person, id: string, action: string) =>
  person.write("POST", `/administrators/${id}/${action}`);

const rolesSchema = z.object({ docs: z.array(z.object({ id: z.string() })) });
const findRole = async (name: string) => {
  const { body } = await mara.read(`/roles?where[name][equals]=${encodeURIComponent(name)}`);
  return z.tuple([z.object({ id: z.string() })]).parse(rolesSchema.parse(body).docs)[0].id;
};
const createRole = async (name: string, permissions: readonly string[]) =>
  readId(await mara.create("roles", { name, permissions }));

const invitedSchema = z.object({ id: z.string(), link: z.string() });
const invite = async (person: Person, name: string, roles: readonly string[]) =>
  person.write("POST", "/administrators/invite", { name, email: toEmail(name), roles });
/** Somebody who was invited and has set a password. */
const welcome = async (name: string, ...roles: readonly string[]): Promise<Person> => {
  const { id, link } = invitedSchema.parse((await invite(mara, name, roles)).body);
  const { status, cookie } = await followLink(environment.send, link);
  expect(status).toBe(200);
  return createPerson(environment.send, { id, name, cookie });
};

const readState = async (id: string) => {
  const { body } = await mara.read(`/administrators/${id}?depth=0`);
  return z.object({ state: z.string() }).parse(body).state;
};
const readActions = async (id: string) =>
  (await readCmsAudit(mara, `&where[targetId][equals]=${id}`)).map(
    ({ action, name, result }) => `${name} ${action} ${result}`,
  );

describe("an invitation", () => {
  // [test:content-management/fr-003#1]
  it("has a link that works once and for 24 hours, and a new link replaces it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const answer = await invite(mara, "Ada", [await findRole("Editor")]);
      expect(answer.headers.get("cache-control")).toBe("no-store");
      const { id, link } = invitedSchema.parse(answer.body);
      expect(await readState(id)).toBe("invited");
      expect((await logIn(environment.send, toEmail("Ada"))).status).toBe(401);

      vi.setSystemTime(Date.now() + 24 * HOUR + 1000);
      mara = await signInAgain("Mara", mara.id);
      expect((await followLink(environment.send, link)).status).toBe(403);
      const second = invitedSchema.parse((await act(mara, id, "link")).body).link;
      const third = invitedSchema.parse((await act(mara, id, "link")).body).link;
      expect((await followLink(environment.send, second)).status).toBe(403);

      vi.setSystemTime(Date.now() + 24 * HOUR - 1000);
      const uses = await Promise.all([
        followLink(environment.send, third),
        followLink(environment.send, third),
      ]);
      expect(uses.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([200, 403]);
      expect((await followLink(environment.send, third)).status).toBe(403);
      mara = await signInAgain("Mara", mara.id);
      expect(await readState(id)).toBe("active");
      expect((await logIn(environment.send, toEmail("Ada"))).status).toBe(200);
      const audit = await readCmsAudit(mara);
      expect(JSON.stringify(audit)).not.toContain(new URL(third).pathname.split("/").at(-1));
    } finally {
      vi.useRealTimers();
      mara = await signInAgain("Mara", mara.id);
    }
  });

  it("can be deleted while nobody used it, and somebody who acted stays", async () => {
    const { id } = invitedSchema.parse((await invite(mara, "Typo", [])).body);
    expect((await mara.write("DELETE", `/administrators/${id}`)).status).toBe(200);
    const acted = await welcome("Bela");
    const refused = await mara.write("DELETE", `/administrators/${acted.id}`);
    expect(refused.status).toBe(409);
    expect(readMessage(refused)).toContain("Deactivate this administrator instead");
    expect(await readState(acted.id)).toBe("active");
    expect(await readActions(id)).toEqual([
      "Mara administrator.create done",
      "Mara administrator.link done",
      "Mara administrator.delete done",
    ]);
  });

  it("is refused without the permission, and with an address that somebody has", async () => {
    const editor = await environment.signIn("Editor", "Edda");
    const { id } = invitedSchema.parse((await invite(mara, "Cleo", [])).body);
    expect((await invite(editor, "Dana", [])).status).toBe(403);
    for (const action of ["link", "deactivate", "reactivate"])
      expect((await act(editor, id, action)).status, action).toBe(403);
    expect((await invite(mara, "Cleo", [])).status).toBe(400);
    expect(await readState(id)).toBe("invited");
  });
});

const signInAgain = async (name: string, id: string) => {
  const { cookie } = await logIn(environment.send, toEmail(name));
  return createPerson(environment.send, { id, name, cookie });
};

// [test:content-management/fr-003-deactivated#1]
it("shuts a deactivated administrator out with their next request, until somebody reactivates them", async () => {
  const jonas = await welcome("Jonas", await findRole("Editor"));
  const { link } = invitedSchema.parse((await act(mara, jonas.id, "link")).body);
  expect((await jonas.read("/settings")).status).toBe(200);

  expect((await act(mara, jonas.id, "deactivate")).status).toBe(200);
  expect((await jonas.read("/settings")).status).toBe(403);
  expect((await jonas.create("settings", {})).status).toBe(403);
  expect((await followLink(environment.send, link)).status).toBe(403);
  expect((await act(mara, jonas.id, "link")).status).toBe(409);
  expect((await logIn(environment.send, toEmail("Jonas"))).status).toBe(401);

  expect((await act(mara, jonas.id, "reactivate")).status).toBe(200);
  // The sign-in from before stays ended.
  expect((await jonas.read("/settings")).status).toBe(403);
  const again = await signInAgain("Jonas", jonas.id);
  expect((await again.read("/settings")).status).toBe(200);
  expect(await readActions(jonas.id)).toEqual(
    expect.arrayContaining([
      "Mara administrator.deactivate done",
      "Mara administrator.reactivate done",
      "Jonas administrator.password done",
      "Jonas sign-in not_active",
    ]),
  );
});

// [test:content-management/fr-005#1]
it("lets nobody give a permission that they do not have, or change their own roles", async () => {
  const keeper = await createRole("Keeper", [
    "roles.manage",
    "administrators.manage",
    "audit.read",
  ]);
  const reader = await createRole("Reader", ["audit.read"]);
  const kim = await welcome("Kim", keeper);
  const lee = await welcome("Lee");

  const own = readId(await kim.create("roles", { name: "Own", permissions: ["audit.read"] }));
  const foreign = ["audit.read", "wallets.adjust"];
  const refusals = [
    await kim.create("roles", { name: "Rich", permissions: foreign }),
    await kim.save("roles", own, { permissions: foreign }),
    await kim.save("administrators", lee.id, { roles: [await findRole("Editor")] }),
    await invite(kim, "Mila", [await findRole("Support")]),
    await kim.save("administrators", kim.id, { roles: [keeper, reader] }),
    await kim.save("administrators", kim.id, { roles: [] }),
  ];
  expect(refusals.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403, 403]);
  expect(readMessage(refusals[1] ?? { body: null })).toBe(
    "You cannot give what you do not have: wallets.adjust",
  );
  expect(readMessage(refusals[4] ?? { body: null })).toBe("Nobody can change their own roles");

  const unknown = ["no role", "0197a000-0000-7000-8000-00000000000a"];
  for (const role of unknown)
    expect((await mara.save("administrators", lee.id, { roles: [role] })).status, role).toBe(400);

  // Several roles add up, and a change counts from the next request.
  expect((await lee.read("/audit-entries")).status).toBe(403);
  expect((await kim.save("administrators", lee.id, { roles: [own, reader] })).status).toBe(200);
  expect((await lee.read("/audit-entries")).status).toBe(200);
  await kim.save("roles", own, { permissions: ["roles.manage"] });
  expect((await lee.read("/audit-entries")).status).toBe(200);
  expect((await lee.read("/roles")).status).toBe(200);
  await kim.save("roles", reader, { permissions: [] });
  expect((await lee.read("/audit-entries")).status).toBe(403);

  const used = await kim.write("DELETE", `/roles/${own}`);
  expect([used.status, readMessage(used)]).toEqual([409, "1 administrators have this role"]);
  await kim.save("administrators", lee.id, { roles: [] });
  expect((await kim.write("DELETE", `/roles/${own}`)).status).toBe(200);
  expect(await readActions(own)).toEqual([
    "Kim role.create done",
    "Kim role.change done",
    "Kim role.delete done",
  ]);
});

it("gives nobody the link of somebody who may do more", async () => {
  const inviter = await createRole("Inviter", ["administrators.manage"]);
  const noa = await welcome("Noa", inviter);
  const editor = await welcome("Pia", await findRole("Editor"));
  expect((await act(noa, editor.id, "link")).status).toBe(403);
  const equal = await welcome("Rui", inviter);
  expect((await act(noa, equal.id, "link")).status).toBe(200);
});

// [test:content-management/fr-006#1]
it("leaves the role Owner as it is, and everything about owners to owners", async () => {
  const owner = await findRole("Owner");
  // Everything except being an owner.
  const { body } = await mara.read(`/roles/${owner}`);
  const { permissions } = z.object({ permissions: z.array(z.string()) }).parse(body);
  const deputy = await welcome("Sam", await createRole("Deputy", permissions));
  const lee = await welcome("Tess");

  const refusals = [
    await mara.save("roles", owner, { permissions: [] }),
    await mara.save("roles", owner, { name: "Boss" }),
    await mara.write("DELETE", `/roles/${owner}`),
    await deputy.save("administrators", lee.id, { roles: [owner] }),
    await deputy.save("administrators", mara.id, { roles: [] }),
    await deputy.save("administrators", mara.id, { email: toEmail("Sam2") }),
    await invite(deputy, "Uma", [owner]),
    await act(deputy, mara.id, "deactivate"),
    await act(deputy, mara.id, "link"),
  ];
  expect(refusals.map(({ status }) => status)).toEqual(refusals.map(() => 403));

  const last = await act(mara, mara.id, "deactivate");
  expect([last.status, readMessage(last)]).toEqual([409, "The last active owner has to stay"]);
  // An invited owner cannot act yet, so they do not count.
  const { id, link } = invitedSchema.parse((await invite(mara, "Vera", [owner])).body);
  expect((await act(mara, mara.id, "deactivate")).status).toBe(409);
  const { cookie } = await followLink(environment.send, link);
  const vera = createPerson(environment.send, { id, name: "Vera", cookie });
  expect((await vera.save("administrators", mara.id, { roles: [] })).status).toBe(200);
  expect((await vera.save("administrators", mara.id, { roles: [owner] })).status).toBe(200);
  expect((await act(mara, vera.id, "deactivate")).status).toBe(200);
});

// [test:content-management/fr-006-concurrent#1]
it("keeps one owner when two deactivate each other at the same time", async () => {
  let first = mara;
  let second = await welcome("Wim", await findRole("Owner"));
  /* oxlint-disable eslint/no-await-in-loop -- each round starts with two active owners */
  for (let round = 0; round < 5; round += 1) {
    const answers = await Promise.all([
      act(first, second.id, "deactivate"),
      act(second, first.id, "deactivate"),
    ]);
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([200, 403]);
    const [winner, loser] = answers[0]?.status === 200 ? [first, second] : [second, first];
    expect((await act(winner, loser.id, "reactivate")).status).toBe(200);
    [first, second] = [winner, await signInAgain(loser.name, loser.id)];
  }
  /* oxlint-enable eslint/no-await-in-loop */
  mara = [first, second].find(({ name }) => name === "Mara") ?? mara;
});
