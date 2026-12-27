import { randomUUID } from "node:crypto";

import { getMailpitUrls, startMailpit } from "@knit-arcade/test-services";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { waitForTokens } from "./mailbox.ts";
import {
  createEmail,
  PASSWORD,
  readCode,
  readDetails,
  readPlayer,
  registerPlayer,
  signIn,
  startIdentity,
  startStores,
  startTogether,
  WRONG_PASSWORD,
} from "./start-identity.ts";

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

const change = (
  token: string | undefined,
  newPassword = NEW_PASSWORD,
  currentPassword = PASSWORD,
) =>
  platform.send("PUT", "/v1/account/password", { token, body: { currentPassword, newPassword } });

// [test:player-identity/fr-011#1]
describe("A change of the password", () => {
  it("signs out all other browsers, and only the new password works", async () => {
    const { email, token } = await registerPlayer(platform);
    const { token: other } = await signIn(platform, email);
    const answer = await change(token);
    expect(answer.status).toBe(204);
    expect(answer.headers.has("x-session-end")).toBe(false);
    expect(await readPlayer(platform, token)).toBe(email);
    expect(await readPlayer(platform, other)).toBeUndefined();
    expect(await signIn(platform, email)).toEqual({ code: "invalid_credentials" });
    expect(await signIn(platform, email, NEW_PASSWORD)).toHaveProperty("token");
  });

  it("makes links for a reset useless and cancels a new address", async () => {
    const { email, token } = await registerPlayer(platform);
    await platform.send("POST", "/v1/auth/password-reset", { body: { email } });
    const [reset] = await waitForTokens(mailbox, email, "/reset-password");
    const changed = createEmail();
    const body = { email: changed, currentPassword: PASSWORD };
    expect((await platform.send("PUT", "/v1/account/email", { token, body })).status).toBe(202);
    const [link] = await waitForTokens(mailbox, changed, "/confirm-email");

    expect((await change(token)).status).toBe(204);
    const answers = [
      await platform.send("POST", "/v1/auth/password-reset/confirm", {
        body: { token: reset, newPassword: PASSWORD },
      }),
      await platform.send("POST", "/v1/auth/email/confirm", { body: { token: link } }),
    ];
    expect(answers.map(readCode)).toEqual(["link_invalid", "link_invalid"]);
    expect((await platform.send("GET", "/v1/account", { token })).body).toMatchObject({
      account: { email, pendingEmail: null },
    });
  });

  it("changes nothing without a session, with a wrong password or with one that breaks a rule", async () => {
    const { email, token } = await registerPlayer(platform);
    const { token: other } = await signIn(platform, email);
    expect(readCode(await change(undefined))).toBe("sign_in_required");
    const wrong = await change(token, NEW_PASSWORD, WRONG_PASSWORD);
    expect(wrong.status).toBe(422);
    expect(readCode(wrong)).toBe("invalid_credentials");
    const refused = await change(token, email.toUpperCase(), "");
    expect(refused.status).toBe(400);
    expect(readDetails(refused)).toEqual({
      fields: [
        { field: "currentPassword", rule: "required" },
        { field: "newPassword", rule: "equals_email" },
      ],
    });
    expect(readDetails(await change(token, "nine char"))).toEqual({
      fields: [{ field: "newPassword", rule: "too_short" }],
    });
    expect(await readPlayer(platform, other)).toBe(email);
    expect(await signIn(platform, email)).toHaveProperty("token");
  });

  it("is refused if a change in another browser was faster", async () => {
    const { email, token } = await registerPlayer(platform);
    const { token: other } = await signIn(platform, email);
    const passwords = [`goat ${randomUUID()}`, `duck ${randomUUID()}`];
    const sessions = [token, other];
    const answers = await startTogether(
      platform.database,
      email,
      sessions.map((session, index) => () => change(session, passwords[index])),
    );
    const winner = answers.findIndex(({ status }) => status === 204);
    const loser = 1 - winner;
    expect(answers[loser]?.status).toBe(401);
    expect(await readPlayer(platform, sessions[winner])).toBe(email);
    expect(await readPlayer(platform, sessions[loser])).toBeUndefined();
    expect(await signIn(platform, email, passwords[winner])).toHaveProperty("token");
    expect(await signIn(platform, email, passwords[loser])).toHaveProperty("code");
  });
});
