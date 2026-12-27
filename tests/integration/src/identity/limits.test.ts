import { randomUUID } from "node:crypto";

import { getValkeyUrl, startValkey } from "@knit-arcade/test-services";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createEmail,
  createNetwork,
  PASSWORD,
  readCode,
  registerPlayer,
  startIdentity,
  startStores,
  WRONG_PASSWORD,
} from "./start-identity.ts";

const MINUTE_MS = 60_000;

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

function signIn(email: string, password: string, network: string, { send } = platform) {
  return send("POST", "/v1/auth/sign-in", { network, body: { email, password } });
}

// [test:player-identity/fr-020#1]
describe("The limits", () => {
  it("refuse the sixth sign-in after 5 wrong passwords for one address from one network", async () => {
    const { email } = await registerPlayer(platform);
    const network = createNetwork();
    for (let count = 0; count < 5; count += 1) {
      expect(readCode(await signIn(email, WRONG_PASSWORD, network))).toBe("invalid_credentials");
      platform.advance(MINUTE_MS);
    }
    const refused = await signIn(email, PASSWORD, network);
    expect(refused.status).toBe(429);
    expect(readCode(refused)).toBe("rate_limited");
    // The first of them was 5 minutes ago.
    expect(refused.headers.get("retry-after")).toBe("600");
    // Another visitor cannot be locked out this way.
    expect((await signIn(email, PASSWORD, createNetwork())).status).toBe(200);

    platform.advance(10 * MINUTE_MS - 1);
    const early = await signIn(email, PASSWORD, network);
    expect(early.headers.get("retry-after")).toBe("1");
    platform.advance(1);
    expect((await signIn(email, PASSWORD, network)).status).toBe(200);
  });

  it("do not count sign-ins with the right password", async () => {
    const { email } = await registerPlayer(platform);
    const network = createNetwork();
    for (let count = 0; count < 7; count += 1) {
      expect((await signIn(email, PASSWORD, network)).status).toBe(200);
    }
  });

  it("let parallel guesses not pass together", async () => {
    const { email } = await registerPlayer(platform);
    const network = createNetwork();
    const answers = await Promise.all(
      Array.from({ length: 12 }, () => signIn(email, WRONG_PASSWORD, network)),
    );
    const codes = answers.map(readCode);
    expect(codes.filter((code) => code === "invalid_credentials")).toHaveLength(5);
    expect(codes.filter((code) => code === "rate_limited")).toHaveLength(7);
  });

  it("refuse a network after 50 wrong passwords for different addresses", async () => {
    const { email } = await registerPlayer(platform);
    const network = createNetwork();
    for (let count = 0; count < 50; count += 1) {
      const answer = await signIn(createEmail(), WRONG_PASSWORD, network);
      expect(readCode(answer)).toBe("invalid_credentials");
    }
    const refused = await signIn(email, PASSWORD, network);
    expect(readCode(refused)).toBe("rate_limited");
    expect(refused.headers.get("retry-after")).toBe("900");
  });

  it("refuse the eleventh registration of a network within 60 minutes", async () => {
    const network = createNetwork();
    const register = () =>
      platform.send("POST", "/v1/auth/register", {
        key: randomUUID(),
        network,
        body: { email: createEmail(), password: PASSWORD },
      });
    for (let count = 0; count < 10; count += 1) expect((await register()).status).toBe(201);
    platform.advance(60 * MINUTE_MS - 1);
    expect(readCode(await register())).toBe("rate_limited");
    platform.advance(1);
    expect((await register()).status).toBe(201);
  });

  it("refuse the fourth reset for one address within 60 minutes, with or without an account", async () => {
    const { email } = await registerPlayer(platform);
    for (const address of [email, createEmail()]) {
      const ask = (network = createNetwork()) =>
        platform.send("POST", "/v1/auth/password-reset", { network, body: { email: address } });
      for (let count = 0; count < 3; count += 1) expect((await ask()).status).toBe(202);
      platform.advance(60 * MINUTE_MS - 1);
      expectLimited(await ask(), "1");
      expect(await countEmails(address)).toBe(3);
      platform.advance(1);
      expect((await ask()).status).toBe(202);
    }
  });

  it("refuse the eleventh reset from one network within 60 minutes", async () => {
    const network = createNetwork();
    const ask = (email: string) =>
      platform.send("POST", "/v1/auth/password-reset", { network, body: { email } });
    for (let count = 0; count < 10; count += 1) {
      expect((await ask(createEmail())).status).toBe(202);
    }
    const refused = createEmail();
    expectLimited(await ask(refused), "3600");
    expect(await countEmails(refused)).toBe(0);
  });

  it("refuse the fourth email of an account for confirmation or change within 60 minutes", async () => {
    const { token } = await registerPlayer(platform);
    const taken = await registerPlayer(platform);
    const change = (email: string) =>
      platform.send("PUT", "/v1/account/email", {
        token,
        body: { email, currentPassword: PASSWORD },
      });
    const confirm = () => platform.send("POST", "/v1/account/email/verification", { token });
    expect((await confirm()).status).toBe(202);
    expect((await change(createEmail())).status).toBe(202);
    // Otherwise a player could test any number of addresses.
    expect(readCode(await change(taken.email))).toBe("email_taken");
    const refused = createEmail();
    expectLimited(await change(refused), "3600");
    expectLimited(await confirm(), "3600");
    expect(await countEmails(refused)).toBe(0);
    platform.advance(60 * MINUTE_MS);
    expect((await confirm()).status).toBe(202);
  });

  it("refuse the sixth attempt after 5 wrong current passwords, whatever they were for", async () => {
    const { email, token } = await registerPlayer(platform);
    const wrong = attempts(WRONG_PASSWORD);
    for (const [method, path, body] of [...wrong, ...wrong.slice(0, 2)]) {
      const answer = await platform.send(method, path, { token, body });
      expect(readCode(answer)).toBe("invalid_credentials");
    }
    for (const [method, path, body] of attempts(PASSWORD)) {
      expectLimited(await platform.send(method, path, { token, body }), "900");
    }
    platform.advance(15 * MINUTE_MS);
    const [method, path, body] = attempts(PASSWORD)[0];
    expect((await platform.send(method, path, { token, body })).status).toBe(204);
    expect((await signIn(email, WRONG_PASSWORD, createNetwork())).status).toBe(200);
  });

  it("refuse the sixth export of an account within 60 minutes", async () => {
    const { token } = await registerPlayer(platform);
    const exportAccount = () => platform.send("POST", "/v1/account/export", { token });
    for (let count = 0; count < 5; count += 1) expect((await exportAccount()).status).toBe(200);
    expectLimited(await exportAccount(), "3600");
    platform.advance(60 * MINUTE_MS);
    expect((await exportAccount()).status).toBe(200);
  });
});

/** Everything for which a player enters the current password. */
const attempts = (currentPassword: string) =>
  [
    ["PUT", "/v1/account/password", { currentPassword, newPassword: WRONG_PASSWORD }],
    ["PUT", "/v1/account/email", { currentPassword, email: createEmail() }],
    ["POST", "/v1/account/delete", { currentPassword }],
  ] as const;

function expectLimited(answer: Awaited<ReturnType<typeof platform.send>>, seconds: string): void {
  expect(answer.status).toBe(429);
  expect(readCode(answer)).toBe("rate_limited");
  expect(answer.headers.get("retry-after")).toBe(seconds);
}

/** Without a mail server, everything that was recorded waits. */
async function countEmails(recipient: string): Promise<number> {
  const rows = await platform.database
    .selectFrom("platform.email_message")
    .select("id")
    .where("recipient", "=", recipient)
    .where("kind", "!=", "confirm")
    .execute();
  return rows.length;
}

// [test:player-identity/fr-020-store#1]
it("goes on with the limits in the process when the store stops between two wrong passwords", async () => {
  const valkey = await startValkey();
  await using own = await startIdentity({ stores, valkeyUrl: getValkeyUrl(valkey) });
  const { email } = await registerPlayer(own);
  const network = createNetwork();
  expect((await signIn(email, WRONG_PASSWORD, network, own)).status).toBe(401);
  await valkey.stop();

  for (let count = 0; count < 5; count += 1) {
    const answer = await signIn(email, WRONG_PASSWORD, network, own);
    expect(readCode(answer)).toBe("invalid_credentials");
  }
  const refused = await signIn(email, WRONG_PASSWORD, network, own);
  expect(readCode(refused)).toBe("rate_limited");
  expect(refused.headers.get("retry-after")).toBe("900");
  expect((await signIn(email, PASSWORD, createNetwork(), own)).status).toBe(200);
  expect(own.logs()).toContain("limits counted in the process");
});

it("does not count a sign-in that failed because the database is down", async () => {
  await using broken = await startIdentity({
    stores,
    databaseUrl: "postgres://knit:knit@127.0.0.1:1/knit",
  });
  const network = createNetwork();
  for (let count = 0; count < 7; count += 1) {
    const answer = await signIn(createEmail(), PASSWORD, network, broken);
    expect(answer.status).toBe(503);
    expect(readCode(answer)).toBe("unavailable");
  }
});
