import { randomUUID } from "node:crypto";

import { getMailpitUrls, startMailpit } from "@knit-arcade/test-services";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { readMessages, waitForMessage, waitForTokens } from "./mailbox.ts";
import {
  createEmail,
  findAccountId,
  PASSWORD,
  readCode,
  readDetails,
  readPlayer,
  registerPlayer,
  signIn,
  startIdentity,
  startStores,
  startTogether,
} from "./start-identity.ts";

const MINUTE_MS = 60_000;
const NEW_PASSWORD = `goat ${randomUUID()}`;

let stores: Awaited<ReturnType<typeof startStores>>;
let mailpit: Awaited<ReturnType<typeof startMailpit>>;
let mailbox: string;
let platform: Awaited<ReturnType<typeof startIdentity>>;

beforeAll(async () => {
  [stores, mailpit] = await Promise.all([startStores(), startMailpit()]);
  const urls = getMailpitUrls(mailpit);
  mailbox = urls.mailbox;
  platform = await startIdentity({ stores, smtpUrl: urls.smtp });
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await Promise.all([stores[Symbol.asyncDispose](), mailpit.stop()]);
});

const request = (email: string) =>
  platform.send("POST", "/v1/auth/password-reset", { body: { email } });

const reset = (token: string | undefined, newPassword = NEW_PASSWORD) =>
  platform.send("POST", "/v1/auth/password-reset/confirm", { body: { token, newPassword } });

async function requestToken(email: string, count = 1): Promise<string> {
  expect((await request(email)).status).toBe(202);
  const [token = ""] = await waitForTokens(mailbox, email, "/reset-password", count);
  return token;
}

const isQueueEmpty = async () => {
  const rows = await platform.database
    .selectFrom("platform.email_message")
    .select("id")
    .where("kind", "=", "reset")
    .execute();
  return rows.length === 0;
};

// [test:player-identity/fr-010#1]
describe("A reset of the password", () => {
  it("with a link ends all sessions and signs nobody in", async () => {
    const { email, token: session } = await registerPlayer(platform);
    const { token: other } = await signIn(platform, email);
    const stranger = await registerPlayer(platform);
    const token = await requestToken(` ${email.toUpperCase()} `.trim());
    // The request alone changes nothing.
    expect(await readPlayer(platform, session)).toBe(email);

    const answer = await reset(token);
    expect(answer.status).toBe(204);
    expect(answer.token).toBeUndefined();
    expect(answer.headers.get("x-session-end")).toBe("1");
    expect(await readPlayer(platform, session)).toBeUndefined();
    expect(await readPlayer(platform, other)).toBeUndefined();
    expect(await readPlayer(platform, stranger.token)).toBe(stranger.email);
    expect(await signIn(platform, email)).toEqual({ code: "invalid_credentials" });
    const { token: next } = await signIn(platform, email, NEW_PASSWORD);
    expect(await readPlayer(platform, next)).toBe(email);
    expect(await signIn(platform, stranger.email)).toHaveProperty("token");
  });

  it("looks the same for an unknown address, which gets no email", async () => {
    const { email } = await registerPlayer(platform);
    const stranger = createEmail();
    const known = await request(email);
    const unknown = await request(stranger);
    for (const { status, body } of [known, unknown]) {
      expect(status).toBe(202);
      expect(body).toEqual({});
    }
    expect([...unknown.headers.keys()].toSorted()).toEqual([...known.headers.keys()].toSorted());
    await waitForTokens(mailbox, email, "/reset-password");
    await vi.waitFor(async () => expect(await isQueueEmpty()).toBe(true), { timeout: 20_000 });
    expect(await readMessages(mailbox, stranger)).toEqual([]);
    for (const address of [email, stranger]) expect(platform.logs()).not.toContain(address);
  });

  it("works once, and only for 60 minutes", async () => {
    const { email } = await registerPlayer(platform);
    const late = await requestToken(email);
    platform.advance(60 * MINUTE_MS);
    const refused = await reset(late);
    expect(refused.status).toBe(410);
    expect(readCode(refused)).toBe("link_invalid");
    expect(await signIn(platform, email)).toHaveProperty("token");

    const token = await requestToken(email, 2);
    platform.advance(60 * MINUTE_MS - 1);
    expect((await reset(token)).status).toBe(204);
    expect(readCode(await reset(token, PASSWORD))).toBe("link_invalid");
    expect(await signIn(platform, email, NEW_PASSWORD)).toHaveProperty("token");
  });

  it("makes all other links useless, also those that are not sent yet, and cancels a new address", async () => {
    const { email, token: session } = await registerPlayer(platform);
    await requestToken(email);
    await requestToken(email, 2);
    const [newer = "", older = ""] = await waitForTokens(mailbox, email, "/reset-password", 2);
    const changed = createEmail();
    const change = { email: changed, currentPassword: PASSWORD };
    const asked = await platform.send("PUT", "/v1/account/email", { token: session, body: change });
    expect(asked.status).toBe(202);
    const [changeToken] = await waitForTokens(mailbox, changed, "/confirm-email");
    // The mail server refused this one until now.
    await platform.database
      .insertInto("platform.email_message")
      .values({
        id: randomUUID(),
        kind: "reset",
        recipient: email.toUpperCase(),
        created_at: platform.now(),
        give_up_at: new Date(platform.now().getTime() + 60 * MINUTE_MS),
        next_attempt_at: new Date(platform.now().getTime() + 30 * MINUTE_MS),
        attempts: 3,
        state: "waiting",
      })
      .execute();

    expect((await reset(older)).status).toBe(204);
    expect(readCode(await reset(newer, PASSWORD))).toBe("link_invalid");
    expect(await isQueueEmpty()).toBe(true);
    const confirmation = await platform.send("POST", "/v1/auth/email/confirm", {
      body: { token: changeToken },
    });
    expect(readCode(confirmation)).toBe("link_invalid");
    const { token } = await signIn(platform, email, NEW_PASSWORD);
    const { body } = await platform.send("GET", "/v1/account", { token });
    expect(body).toMatchObject({ account: { email, pendingEmail: null } });
  });

  it("refuses a password that breaks a rule, and the link goes on working", async () => {
    const { email } = await registerPlayer(platform);
    const token = await requestToken(email);
    for (const [password, rule] of [
      ["", "required"],
      ["nine char", "too_short"],
      ["x".repeat(129), "too_long"],
      [email.toUpperCase(), "equals_email"],
    ] as const) {
      const refused = await reset(token, password);
      expect(refused.status).toBe(400);
      expect(readDetails(refused)).toEqual({ fields: [{ field: "newPassword", rule }] });
    }
    expect((await reset(token)).status).toBe(204);
  });

  it("refuses a link of another kind, an unknown one, and one without a valid form", async () => {
    const { email } = await registerPlayer(platform);
    const [confirmation] = await waitForTokens(mailbox, email, "/confirm-email");
    expect(readCode(await reset(confirmation))).toBe("link_invalid");
    expect(readCode(await reset("x".repeat(43)))).toBe("link_invalid");
    expect(readCode(await reset("short"))).toBe("invalid_request");
    expect(readCode(await request("purl"))).toBe("invalid_request");
    expect(await signIn(platform, email)).toHaveProperty("token");
  });

  it("works for a blocked account, whose sign-in stays refused", async () => {
    const { email } = await registerPlayer(platform);
    const accountId = await findAccountId(platform.database, email);
    const token = await requestToken(email);
    await platform.database.transaction().execute((tx) =>
      platform.identity.accounts.blockAccount(tx, {
        accountId,
        reason: "Insulting others",
        endsAt: null,
        administratorId: "admin",
      }),
    );
    expect((await reset(token)).status).toBe(204);
    expect(await signIn(platform, email, NEW_PASSWORD)).toEqual({ code: "account_blocked" });
  });
});

it("leaves no session to a sign-in with the old password at the same time", async () => {
  // Whoever is first at the account, the other one comes too late.
  for (const isResetFirst of [true, false]) {
    const { email } = await registerPlayer(platform);
    await waitForMessage(mailbox, email);
    const token = await requestToken(email);
    const requests = [
      async () => ({ status: (await reset(token)).status }),
      () => signIn(platform, email),
    ];
    if (!isResetFirst) requests.reverse();
    await startTogether<unknown>(platform.database, email, requests);
    expect(await signIn(platform, email)).toEqual({ code: "invalid_credentials" });
    const sessions = await platform.database
      .selectFrom("platform.sign_in_session")
      .select("started_at")
      .where("account_id", "=", await findAccountId(platform.database, email))
      .execute();
    expect(sessions).toEqual([]);
  }
});

// [test:player-identity/fr-010-race#1]
it("sets one password when two requests use one link at the same instant", async () => {
  const { email } = await registerPlayer(platform);
  await waitForMessage(mailbox, email);
  const token = await requestToken(email);
  const passwords = [`goat ${randomUUID()}`, `duck ${randomUUID()}`];
  const answers = await startTogether(
    platform.database,
    email,
    passwords.map((password) => () => reset(token, password)),
  );
  expect(answers.map(({ status }) => String(status)).toSorted()).toEqual(["204", "410"]);
  const winner = answers.findIndex(({ status }) => status === 204);
  expect(await signIn(platform, email, passwords[winner])).toHaveProperty("token");
  expect(await signIn(platform, email, passwords[1 - winner])).toEqual({
    code: "invalid_credentials",
  });
});
