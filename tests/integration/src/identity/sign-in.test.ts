import { argon2Sync, randomUUID } from "node:crypto";

import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createEmail,
  PASSWORD,
  readCode,
  readDetails,
  registerPlayer,
  startIdentity,
  startStores,
  WRONG_PASSWORD,
} from "./start-identity.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

let stores: Awaited<ReturnType<typeof startStores>>;
let platform: Awaited<ReturnType<typeof startIdentity>>;

beforeAll(async () => {
  stores = await startStores();
  platform = await startIdentity({ stores });
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await stores[Symbol.asyncDispose]();
});

function signIn(email: string, password = PASSWORD, token?: string) {
  return platform.send("POST", "/v1/auth/sign-in", { body: { email, password }, token });
}

const signOut = (token: string | undefined, body?: unknown) =>
  platform.send("POST", "/v1/auth/sign-out", { token, body });

const readNames = (headers: Headers) => [...headers.keys()].toSorted();

const encode = (bytes: Buffer) => bytes.toString("base64").replaceAll("=", "");

/** The address of the player to whom a request belongs, or nothing for a guest. */
async function readPlayer(token: string | undefined): Promise<string | undefined> {
  const { status, body } = await platform.send("GET", "/v1/account", { token });
  expect(status).toBe(200);
  const state = z.object({ account: z.object({ email: z.string() }).nullable() }).parse(body);
  return state.account?.email;
}

async function measure(work: () => Promise<unknown>): Promise<number> {
  const durations: number[] = [];
  for (let count = 0; count < 5; count += 1) {
    const startedAt = performance.now();
    await work();
    durations.push(performance.now() - startedAt);
  }
  return durations.toSorted((a, b) => a - b)[2] ?? 0;
}

// [test:player-identity/fr-006#1]
describe("A sign-in", () => {
  it("with the right password starts a session, whatever the spelling of the address", async () => {
    const { email } = await registerPlayer(platform);
    const answer = await signIn(` ${email.toUpperCase()} `);
    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({ email });
    expect(await readPlayer(answer.token)).toBe(email);
  });

  it("gets the same answer for a wrong password and an unknown address, after the same work", async () => {
    const { email } = await registerPlayer(platform);
    const wrong = await signIn(email, WRONG_PASSWORD);
    const unknown = await signIn(createEmail(), WRONG_PASSWORD);
    const withoutId = ({ status, body }: typeof wrong) => ({
      status,
      body: JSON.stringify(body).replace(/"requestId":"[^"]+"/, ""),
    });
    expect(wrong.status).toBe(401);
    expect(readCode(wrong)).toBe("invalid_credentials");
    expect(withoutId(unknown)).toEqual(withoutId(wrong));
    expect(readNames(unknown.headers)).toEqual(readNames(wrong.headers));
    // Also a password that no new account could have is only a wrong one.
    expect(readCode(await signIn(email, "short"))).toBe("invalid_credentials");

    const known = await measure(() => signIn(email, WRONG_PASSWORD));
    const nobody = await measure(() => signIn(createEmail(), WRONG_PASSWORD));
    // Without the work for the password, it would take a small part of the time.
    expect(nobody).toBeGreaterThan(known / 3);
  });

  it("replaces the session that the browser had", async () => {
    const first = await registerPlayer(platform);
    const second = await registerPlayer(platform);
    const { token } = await signIn(second.email, PASSWORD, first.token);
    expect(await readPlayer(token)).toBe(second.email);
    expect(await readPlayer(first.token)).toBeUndefined();
    // A session in another browser is not concerned.
    expect(await readPlayer(second.token)).toBe(second.email);
  });

  it("keeps the session that the browser had if it is refused", async () => {
    const { email, token } = await registerPlayer(platform);
    expect((await signIn(email, WRONG_PASSWORD, token)).token).toBeUndefined();
    expect(await readPlayer(token)).toBe(email);
  });

  it("names fields that no account can have", async () => {
    const answer = await signIn("purl", "s".repeat(129));
    expect(answer.status).toBe(400);
    expect(readDetails(answer)).toEqual({
      fields: [
        { field: "email", rule: "invalid" },
        { field: "password", rule: "too_long" },
      ],
    });
  });

  it("is refused while the account is blocked, and says so only after the right password", async () => {
    const { email, token } = await registerPlayer(platform);
    const endsAt = new Date(platform.now().getTime() + DAY_MS);
    await sql`
      insert into platform.account_block (id, account_id, reason, blocked_by, starts_at, ends_at)
      select ${randomUUID()}, id, 'Insulting others', 'admin', ${platform.now()}, ${endsAt}
      from platform.account where email_key = ${email}`.execute(platform.database);
    const refused = await signIn(email);
    expect(refused.status).toBe(403);
    expect(readCode(refused)).toBe("account_blocked");
    expect(readDetails(refused)).toEqual({ blockedUntil: endsAt.toISOString() });
    expect(readCode(await signIn(email, WRONG_PASSWORD))).toBe("invalid_credentials");
    expect(await readPlayer(token)).toBeUndefined();
  });

  it("stores a new hash if the parameters have changed since", async () => {
    const { email } = await registerPlayer(platform);
    // The hash of the same password with one pass, made with `crypto.argon2Sync`.
    const nonce = Buffer.alloc(16, 7);
    const tag = argon2Sync("argon2id", {
      message: PASSWORD,
      nonce,
      parallelism: 1,
      tagLength: 32,
      memory: 19_456,
      passes: 1,
    });
    const old = `$argon2id$v=19$m=19456,t=1,p=1$${encode(nonce)}$${encode(tag)}`;
    const accounts = platform.database;
    await accounts
      .updateTable("platform.account")
      .set({ password_hash: old })
      .where("email_key", "=", email)
      .execute();
    expect((await signIn(email)).status).toBe(200);
    const { password_hash: stored } = await accounts
      .selectFrom("platform.account")
      .select("password_hash")
      .where("email_key", "=", email)
      .executeTakeFirstOrThrow();
    expect(stored).toContain("t=2,");
    expect((await signIn(email)).status).toBe(200);
  });
});

// [test:player-identity/fr-006-lifetime#1]
describe("A sign-in session", () => {
  it("lives through days 29, 58 and 87, and is over on day 90", async () => {
    const { email, token } = await registerPlayer(platform);
    for (let day = 29; day <= 87; day += 29) {
      platform.advance(29 * DAY_MS);
      expect(await readPlayer(token), `day ${day}`).toBe(email);
    }
    platform.advance(3 * DAY_MS - 1);
    expect(await readPlayer(token)).toBe(email);
    platform.advance(1);
    expect(await readPlayer(token)).toBeUndefined();
  });

  it("is over 30 days after its last use", async () => {
    const [used, unused] = [await registerPlayer(platform), await registerPlayer(platform)];
    platform.advance(DAY_MS);
    expect(await readPlayer(used.token)).toBe(used.email);
    platform.advance(29 * DAY_MS - 1);
    // Looks without using it.
    const { rows } = await sql`
      select from platform.sign_in_session join platform.account on id = account_id
      where email_key = ${unused.email} and last_used_at > ${new Date(platform.now().getTime() - 30 * DAY_MS)}
    `.execute(platform.database);
    expect(rows).toHaveLength(1);
    platform.advance(1);
    expect(await readPlayer(unused.token)).toBeUndefined();
    expect(await readPlayer(used.token)).toBe(used.email);
  });

  it("records its use once an hour", async () => {
    const { email, token } = await registerPlayer(platform);
    const start = platform.now().getTime();
    const readLastUse = async () => {
      await readPlayer(token);
      const { last_used_at: lastUse } = await platform.database
        .selectFrom("platform.sign_in_session")
        .innerJoin("platform.account", "id", "account_id")
        .select("last_used_at")
        .where("email_key", "=", email)
        .executeTakeFirstOrThrow();
      return lastUse.getTime() - start;
    };
    platform.advance(DAY_MS / 24 - 1);
    expect(await readLastUse()).toBe(0);
    platform.advance(1);
    expect(await readLastUse()).toBe(DAY_MS / 24);
  });
});

// [test:player-identity/fr-007-store#1]
it("keeps nothing in the database that signs in", async () => {
  const { token, email } = await registerPlayer(platform);
  expect(token).toMatch(/^[\w-]{43}$/);
  const { rows: tables } = await sql<{ name: string }>`
    select table_name as name from information_schema.tables where table_schema = 'platform'
  `.execute(platform.database);
  expect(tables.length).toBeGreaterThan(5);
  for (const { name } of tables) {
    const { rows } = await sql<{ content: string }>`
      select t::text as content from ${sql.table(`platform.${name}`)} as t
    `.execute(platform.database);
    const content = rows.map((row) => row.content).join("\n");
    expect(content).not.toContain(token);
    expect(content).not.toContain(Buffer.from(token, "base64url").toString("hex"));
  }
  const { token_hash: stored } = await platform.database
    .selectFrom("platform.sign_in_session")
    .innerJoin("platform.account", "id", "account_id")
    .select("token_hash")
    .where("email_key", "=", email)
    .executeTakeFirstOrThrow();
  expect(await readPlayer(stored.toString("base64url"))).toBeUndefined();
  expect(await readPlayer(token)).toBe(email);
});

// [test:player-identity/fr-007-late#1]
it("does not end a new session with the late answer to a request with the old one", async () => {
  const old = await registerPlayer(platform);
  const { token } = await signIn(old.email, PASSWORD, old.token);
  // The browser sent this before the sign-in, and gets the answer after it.
  const late = await platform.send("GET", "/v1/account", { token: old.token });
  expect(late.body).toEqual({ account: null });
  expect(late.headers.has("x-session-end")).toBe(false);
  expect(late.headers.has("x-session-start")).toBe(false);
  expect(await readPlayer(token)).toBe(old.email);
});

// [test:player-identity/fr-009#1]
describe("A sign-out", () => {
  it("ends the session of this browser, and can be repeated", async () => {
    const { email, token } = await registerPlayer(platform);
    const other = await signIn(email);
    for (let count = 0; count < 2; count += 1) {
      const answer = await signOut(token);
      expect(answer.status).toBe(204);
      expect(answer.headers.get("x-session-end")).toBe("1");
      expect(await readPlayer(token)).toBeUndefined();
    }
    expect(await readPlayer(other.token)).toBe(email);
    expect((await signOut(undefined)).status).toBe(204);
  });

  it("ends all sessions of the account, and none of another one", async () => {
    const { email, token } = await registerPlayer(platform);
    const others = [await signIn(email), await signIn(email)];
    const stranger = await registerPlayer(platform);
    expect((await signOut(token, { everywhere: true })).status).toBe(204);
    for (const ended of [token, ...others.map((other) => other.token)]) {
      expect(await readPlayer(ended)).toBeUndefined();
    }
    expect(await readPlayer(stranger.token)).toBe(stranger.email);
    expect((await signOut(token, { everywhere: true })).status).toBe(204);
  });

  it("does nothing if it cannot be understood", async () => {
    const { email, token } = await registerPlayer(platform);
    expect((await signOut(token, { everywhere: "yes" })).status).toBe(400);
    expect(await readPlayer(token)).toBe(email);
  });
});
