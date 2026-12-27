import { randomBytes, randomUUID } from "node:crypto";

import { Refusal } from "@knit-arcade/api/refusal";
import { accountSchema } from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createRecordedWallet } from "./recorded-wallet.ts";
import {
  createEmail,
  createNetwork,
  PASSWORD,
  readCode,
  readDetails,
  registerPlayer,
  startIdentity,
  startStores,
  WRONG_PASSWORD,
} from "./start-identity.ts";

const HOUR_MS = 60 * 60 * 1000;

let stores: Awaited<ReturnType<typeof startStores>>;
let platform: Awaited<ReturnType<typeof startIdentity>>;
let wallet: ReturnType<typeof createRecordedWallet>;
/** The connections with which the test reads the ledger. */
let ledger: Database;
let isOpen = true;
/** Replaces the random values that choose a nickname. */
let nicknameBytes: Buffer | undefined;

beforeAll(async () => {
  stores = await startStores();
  ledger = createDatabase({ url: stores.databaseUrl, onError: () => {} });
  wallet = createRecordedWallet(ledger);
  platform = await startIdentity({
    stores,
    participants: [wallet],
    random: (size) => (size === 6 ? (nicknameBytes ?? randomBytes(size)) : randomBytes(size)),
    requirePartOpen: () =>
      isOpen ? Promise.resolve() : Promise.reject(new Refusal(503, "part_closed", "Closed")),
  });
});

beforeEach(() => {
  isOpen = true;
  nicknameBytes = undefined;
  wallet.setBroken(false);
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await ledger.destroy();
  await stores[Symbol.asyncDispose]();
});

function register(
  email: string,
  { password = PASSWORD, key = randomUUID(), network = createNetwork() } = {},
) {
  return platform.send("POST", "/v1/auth/register", { key, network, body: { email, password } });
}

async function countAccounts(email: string): Promise<number> {
  const rows = await platform.database
    .selectFrom("platform.account")
    .select("id")
    .where("email_key", "=", email.trim().toLowerCase())
    .execute();
  return rows.length;
}

// [test:player-identity/fr-001-closed#1]
it("refuses a registration while it is switched off, and changes nothing else", async () => {
  const player = await registerPlayer(platform);
  const key = randomUUID();
  const repeated = createEmail();
  expect((await register(repeated, { key })).status).toBe(201);
  isOpen = false;

  const email = createEmail();
  const refused = await register(email);
  expect(refused.status).toBe(503);
  expect(readCode(refused)).toBe("part_closed");
  expect(refused.token).toBeUndefined();
  expect(await countAccounts(email)).toBe(0);

  const signedIn = await platform.send("POST", "/v1/auth/sign-in", {
    body: { email: player.email, password: PASSWORD },
  });
  expect(signedIn.status).toBe(200);
  expect((await register(repeated, { key })).status).toBe(200);
  const signedOut = await platform.send("POST", "/v1/auth/sign-out", { token: player.token });
  expect(signedOut.status).toBe(204);

  isOpen = true;
  expect((await register(email)).status).toBe(201);
});

// [test:player-identity/fr-002#1]
it("creates account, nickname, wallet and starting balance together", async () => {
  const email = createEmail();
  const answer = await register(` ${email} `);
  expect(answer.status).toBe(201);
  const account = accountSchema.parse(answer.body);
  expect(account).toEqual({
    nickname: expect.stringMatching(/^[A-Z][a-z]+[A-Z][a-z]+\d{4}$/),
    email,
    emailConfirmed: false,
    pendingEmail: null,
    registeredAt: platform.now().toISOString(),
  });
  // Nothing in the answer but this, in particular not the identifier.
  expect(Object.keys(account).toSorted()).toEqual(Object.keys(Object(answer.body)).toSorted());
  expect(await wallet.readPostings(email)).toEqual([1000]);
  const state = await platform.send("GET", "/v1/account", { token: answer.token });
  expect(state.body).toEqual({ account });
});

// [test:player-identity/fr-002-replay#1]
describe("A repeated registration", () => {
  it("answers with the same account and a new session, and with one starting balance", async () => {
    const email = createEmail();
    const key = randomUUID();
    const first = await register(email, { key });
    const second = await register(email, { key });
    expect(second.status).toBe(200);
    expect(second.headers.get("idempotent-replay")).toBe("true");
    expect(first.headers.get("idempotent-replay")).toBeNull();
    expect(second.body).toEqual(first.body);
    expect(second.token).not.toBe(first.token);
    const state = await platform.send("GET", "/v1/account", { token: second.token });
    expect(state.body).toEqual({ account: first.body });
    expect(await wallet.readPostings(email)).toEqual([1000]);
  });

  it("gives simultaneous requests with one key the same account", async () => {
    const email = createEmail();
    const key = randomUUID();
    const answers = await Promise.all(Array.from({ length: 5 }, () => register(email, { key })));
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(4);
    expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(await wallet.readPostings(email)).toEqual([1000]);
  });

  it("is refused with other inputs", async () => {
    const email = createEmail();
    const key = randomUUID();
    await register(email, { key });
    for (const other of [
      await register(createEmail(), { key }),
      await register(email, { key, password: WRONG_PASSWORD }),
    ]) {
      expect(other.status).toBe(409);
      expect(readCode(other)).toBe("idempotency_conflict");
      expect(other.token).toBeUndefined();
    }
    expect(await wallet.readPostings(email)).toEqual([1000]);
  });

  it("works for 24 hours, and then counts as a new one", async () => {
    const email = createEmail();
    const key = randomUUID();
    await register(email, { key });
    platform.advance(24 * HOUR_MS - 1);
    expect((await register(email, { key })).status).toBe(200);
    platform.advance(1);
    expect(readCode(await register(email, { key }))).toBe("email_taken");
    expect((await register(createEmail(), { key })).status).toBe(201);
  });
});

// [test:player-identity/fr-002-rollback#1]
it("leaves nothing behind if the starting balance cannot be written", async () => {
  const email = createEmail();
  const key = randomUUID();
  wallet.setBroken(true);
  const failed = await register(email, { key });
  expect(failed.status).toBe(500);
  expect(failed.token).toBeUndefined();
  expect(await countAccounts(email)).toBe(0);
  const keys = await platform.database
    .selectFrom("platform.registration_key")
    .select("key")
    .where("key", "=", key)
    .execute();
  expect(keys).toEqual([]);

  wallet.setBroken(false);
  expect((await register(email, { key })).status).toBe(201);
  expect(await wallet.readPostings(email)).toEqual([1000]);
});

// [test:player-identity/fr-003#1]
describe("An address", () => {
  it("belongs to one account, whatever its spelling", async () => {
    const email = createEmail();
    expect((await register(email)).status).toBe(201);
    for (const spelling of [email, email.toUpperCase(), `  ${email}\t`]) {
      const answer = await register(spelling);
      expect(answer.status).toBe(409);
      expect(readCode(answer)).toBe("email_taken");
      expect(answer.token).toBeUndefined();
    }
    expect(await countAccounts(email)).toBe(1);
  });

  it("may have 254 characters, and not 255", async () => {
    const domain = `${"d".repeat(61)}.${"e".repeat(61)}.${"f".repeat(61)}.org`;
    const longest = `${randomBytes(32)
      .toString("hex")
      .slice(0, 254 - domain.length - 1)}@${domain}`;
    expect(longest).toHaveLength(254);
    expect((await register(` ${longest} `)).status).toBe(201);
    const refused = await register(`a${longest}`);
    expect(refused.status).toBe(400);
    expect(readDetails(refused)).toEqual({ fields: [{ field: "email", rule: "too_long" }] });
  });

  it.each(["purl", "purl@example", "pürl@example.com", "purl @example.com"])(
    "is refused as %s",
    async (email) => {
      const answer = await register(email);
      expect(answer.status).toBe(400);
      expect(readCode(answer)).toBe("invalid_request");
      expect(readDetails(answer)).toEqual({ fields: [{ field: "email", rule: "invalid" }] });
      expect(await countAccounts(email)).toBe(0);
    },
  );
});

// [test:player-identity/fr-004#1]
describe("A password", () => {
  it("is refused with the name of the rule that it breaks", async () => {
    const email = createEmail();
    for (const [password, rule] of [
      ["", "required"],
      ["nine char", "too_short"],
      ["s".repeat(129), "too_long"],
      ["QwertyUiop", "common"],
      [email.toUpperCase(), "equals_email"],
    ] as const) {
      const answer = await register(email, { password });
      expect(answer.status).toBe(400);
      expect(readDetails(answer)).toEqual({ fields: [{ field: "password", rule }] });
    }
    expect(await countAccounts(email)).toBe(0);
    expect((await register(email, { password: "s".repeat(128) })).status).toBe(201);
  });

  it("is neither stored nor logged, also after a failure", async () => {
    const password = `sheep ${randomUUID()}`;
    const email = createEmail();
    wallet.setBroken(true);
    await register(email, { password });
    wallet.setBroken(false);
    const { token = "" } = await register(email, { password });
    await register(email, { password });
    await platform.send("POST", "/v1/auth/sign-in", { body: { email, password } });
    await platform.send("POST", "/v1/auth/sign-in", { body: { email, password: `${password}!` } });

    const { rows } = await sql<{ stored: string }>`
      select account::text as stored from platform.account where email_key = ${email}
    `.execute(platform.database);
    expect(rows[0]?.stored).toContain("$argon2id$v=19$m=19456,t=2,p=1$");
    expect(JSON.stringify(rows)).not.toContain(password);
    expect(platform.logs()).toContain("unexpected error");
    for (const secret of [password, email, token]) expect(platform.logs()).not.toContain(secret);
  });
});

// [test:player-identity/fr-005-exhausted#1]
it("creates nothing if all 10 generated nicknames are taken", async () => {
  nicknameBytes = Buffer.from([1, 2, 0, 0, 0, 3]);
  expect((await register(createEmail())).status).toBe(201);
  const postings = await wallet.countPostings();
  const email = createEmail();
  const network = createNetwork();
  // More often than the limit for registrations, which does not count them.
  for (let count = 0; count < 11; count += 1) {
    const refused = await register(email, { network });
    expect(refused.status).toBe(503);
    expect(readCode(refused)).toBe("unavailable");
  }
  expect(await countAccounts(email)).toBe(0);
  expect(await wallet.countPostings()).toBe(postings);
  nicknameBytes = undefined;
  expect((await register(email, { network })).status).toBe(201);
});

// [test:player-identity/fr-020-repeat#1]
describe("The limit for registrations", () => {
  it("does not count the repetition of the tenth one, and refuses the eleventh", async () => {
    const network = createNetwork();
    for (let count = 0; count < 9; count += 1) await register("not an address", { network });
    const email = createEmail();
    const key = randomUUID();
    const tenth = await register(email, { key, network });
    expect(tenth.status).toBe(201);

    const repeated = await register(email, { key, network });
    expect(repeated.status).toBe(200);
    expect(repeated.body).toEqual(tenth.body);
    expect(repeated.token).toBeDefined();
    const eleventh = await register(createEmail(), { network });
    expect(eleventh.status).toBe(429);
    expect(readCode(eleventh)).toBe("rate_limited");
    expect(Number(eleventh.headers.get("retry-after"))).toBe(3600);
  });

  it("counts a repetition with another password as a failed sign-in", async () => {
    const network = createNetwork();
    const email = createEmail();
    const key = randomUUID();
    await register(email, { key, network });
    for (let count = 0; count < 5; count += 1) {
      const answer = await register(email, { key, network, password: `wrong sheep ${count}` });
      expect(readCode(answer)).toBe("idempotency_conflict");
    }
    expect(readCode(await register(email, { key, network }))).toBe("rate_limited");
    const signIn = await platform.send("POST", "/v1/auth/sign-in", {
      network,
      body: { email, password: PASSWORD },
    });
    expect(readCode(signIn)).toBe("rate_limited");
  });
});

// [test:player-identity/sc-003#1]
it("leaves one account after 20 simultaneous registrations with one address", async () => {
  const email = createEmail();
  const postings = await wallet.countPostings();
  const answers = await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      register(index % 2 === 0 ? email : email.toUpperCase()),
    ),
  );
  const created = answers.filter(({ status }) => status === 201);
  expect(created).toHaveLength(1);
  const others = answers.filter((answer) => !created.includes(answer));
  const codes = new Set(others.map(readCode));
  expect(codes).toContain("email_taken");
  // A slow machine lets some of them wait too long for the hash of their password.
  codes.delete("unavailable");
  expect(codes).toEqual(new Set(["email_taken"]));

  const accounts = await platform.database
    .selectFrom("platform.account")
    .select("nickname")
    .where("email_key", "=", email)
    .execute();
  expect(accounts).toEqual([{ nickname: accountSchema.parse(created[0]?.body).nickname }]);
  expect(await wallet.readPostings(email)).toEqual([1000]);
  expect(await wallet.countPostings()).toBe(postings + 1);
});
