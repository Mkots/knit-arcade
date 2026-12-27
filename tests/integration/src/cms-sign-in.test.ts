import { createFirstAdministrator } from "@knit-arcade/cms";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  createPerson,
  type Environment,
  followLink,
  logIn,
  ORIGIN,
  PASSWORD,
  type Person,
  readCmsAudit,
  readMessage,
  startEnvironment,
} from "./cms-support.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MARA = "mara@knit-arcade.test";
const REFUSAL = "The email address or the password is wrong";
let start = new Date("2027-01-20T09:30:00.000Z").getTime();

let environment: Environment;

/** Payload reads the time of the process, so this replaces `Date` and leaves every timer as it is. */
const pass = (milliseconds: number) => vi.setSystemTime(Date.now() + milliseconds);

beforeAll(async () => {
  environment = await startEnvironment({ platformKinds: [] });
});
beforeEach(() => {
  start += 1000 * HOUR;
  vi.useFakeTimers({ toFake: ["Date"], now: start });
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => environment[Symbol.asyncDispose]());

const createFirst = async (email: string) =>
  createFirstAdministrator(environment.payload, { name: "Mara", email, origin: ORIGIN });

/** Whether the CMS knows the person behind a cookie. */
const isSignedIn = async (cookie: string) => {
  const { body } = await environment.send("/administrators/me", { cookie });
  return z.object({ user: z.object({}).nullable() }).parse(body).user !== null;
};

const meetMara = async (): Promise<Person> => {
  const { status, cookie, body } = await logIn(environment.send, MARA);
  expect(status).toBe(200);
  const { user } = z.object({ user: z.object({ id: z.string() }) }).parse(body);
  return createPerson(environment.send, { id: user.id, name: "Mara", cookie });
};

// [test:content-management/fr-001#1]
it("lets the operator create the first administrator once, and nobody register", async () => {
  const register = {
    method: "POST",
    body: { name: "Eve", email: "eve@knit-arcade.test", password: PASSWORD },
  };
  const registerEverywhere = async () => {
    for (const path of [
      "/administrators/first-register",
      "/administrators",
      "/administrators/invite",
    ])
      expect((await environment.send(path, register)).status, path).toBe(403);
  };
  await registerEverywhere();

  // Nobody used the first link in time, and the CMS would stay closed for ever.
  const unused = z.string().parse(await createFirst("typo@knit-arcade.test"));
  expect(await createFirst(MARA)).toBeUndefined();
  pass(24 * HOUR);
  const links = await Promise.all([createFirst(MARA), createFirst(MARA)]);
  const [link = "", ...others] = links.filter((created) => created !== undefined);
  expect(others).toEqual([]);
  expect((await followLink(environment.send, unused)).status).toBe(403);
  expect(link).toMatch(/^https:\/\/cms\.test\/admin\/reset\/[\da-f]{40}$/);
  expect((await followLink(environment.send, link)).status).toBe(200);

  expect(await createFirst("other@knit-arcade.test")).toBeUndefined();
  pass(76 * HOUR);
  expect(await createFirst("other@knit-arcade.test")).toBeUndefined();
  await registerEverywhere();
  const mara = await meetMara();
  const { body } = await mara.read("/administrators?depth=1");
  expect(body).toMatchObject({
    totalDocs: 1,
    docs: [{ email: MARA, state: "active", roles: [{ name: "Owner" }] }],
  });
});

// [test:content-management/fr-001-player#1]
it("does not know a player, whatever cookie of the platform they bring", async () => {
  const cookies = ["__Host-session", "session", "payload-token"].map(
    (name) => `${name}=${"a".repeat(43)}`,
  );
  for (const cookie of ["", ...cookies, cookies.join("; ")]) {
    expect(await isSignedIn(cookie)).toBe(false);
    for (const path of [
      "/settings",
      "/games",
      "/publications",
      "/administrators",
      "/audit-entries",
    ])
      expect((await environment.send(path, { cookie })).status, path).toBe(403);
  }
});

// [test:content-management/fr-002#1]
it("signs an administrator out after 8 hours, and no refresh extends them", async () => {
  const mara = await meetMara();
  pass(8 * HOUR - MINUTE);
  expect(await isSignedIn(mara.cookie)).toBe(true);
  const refresh = await mara.write("POST", "/administrators/refresh-token");
  expect(refresh.status).toBe(403);
  expect(refresh.headers.get("set-cookie")).toBeNull();
  pass(MINUTE + 1000);
  expect(await isSignedIn(mara.cookie)).toBe(false);
  expect((await mara.read("/settings")).status).toBe(403);
});

it("ends a sign-in when somebody signs out", async () => {
  const mara = await meetMara();
  pass(1);
  expect((await mara.write("POST", "/administrators/logout")).status).toBe(200);
  expect(await isSignedIn(mara.cookie)).toBe(false);
  pass(1);
  const entries = await readCmsAudit(await meetMara());
  expect(entries.slice(-2).map(({ action }) => action)).toEqual(["sign-out", "sign-in"]);
});

// [test:content-management/fr-002-lock#1]
it("refuses the right password after 5 wrong ones for 15 minutes, always with the same text", async () => {
  await environment.signIn("Editor", "Jonas");
  const { docs } = await environment.payload.find({
    overrideAccess: true,
    collection: "administrators",
    where: { name: { equals: "Jonas" } },
  });
  const refusals: unknown[] = [];
  const refuse = async (email: string, password: string) => {
    pass(1);
    const { status, body, cookie } = await logIn(environment.send, email, password);
    expect(cookie).toBe("");
    refusals.push({ status, body });
  };

  for (let count = 0; count < 4; count += 1) await refuse(MARA, "wrong password");
  const mara = await meetMara();
  for (let count = 0; count < 5; count += 1) await refuse(MARA, "wrong password");
  await refuse(MARA, PASSWORD);
  pass(15 * MINUTE - 1000);
  await refuse(MARA, PASSWORD);
  // Attempts during the lock do not extend it.
  pass(1000);
  expect((await logIn(environment.send, MARA)).status).toBe(200);

  await mara.write("POST", `/administrators/${docs[0]?.id}/deactivate`);
  await refuse("jonas@knit-arcade.test", PASSWORD);
  await refuse("nobody@knit-arcade.test", PASSWORD);
  expect(new Set(refusals.map((refusal) => JSON.stringify(refusal))).size).toBe(1);
  expect(refusals[0]).toEqual({ status: 401, body: { errors: [{ message: REFUSAL }] } });

  const audit = await readCmsAudit(
    mara,
    "&where[action][equals]=sign-in&where[result][not_equals]=done",
  );
  expect(audit.map(({ name, result }) => [name, result])).toEqual([
    ...Array.from({ length: 8 }, () => ["Mara", "wrong_password"]),
    // The fifth one locks the account.
    ...Array.from({ length: 3 }, () => ["Mara", "locked"]),
    ["Jonas", "not_active"],
    [null, "unknown_address"],
  ]);
  expect(JSON.stringify(audit)).not.toContain("nobody@");
});

it("needs a password of at least 12 characters, which only a link can set", async () => {
  const mara = await meetMara();
  const own = await mara.save("administrators", mara.id, {
    password: `${PASSWORD}2`,
  });
  expect(own.status).toBe(403);
  const forgotten = await environment.send("/administrators/forgot-password", {
    method: "POST",
    body: { email: MARA },
  });
  expect(forgotten.status).toBe(403);

  const invited = await mara.write("POST", "/administrators/invite", {
    name: "Ada",
    email: "ada@knit-arcade.test",
    roles: [],
  });
  const { link } = z.object({ link: z.string() }).parse(invited.body);
  const short = await followLink(environment.send, link, "11 letters.");
  expect(short.status).toBe(400);
  expect(readMessage(short)).toContain("password");
  expect((await followLink(environment.send, link, "12 letters..")).status).toBe(200);
});
