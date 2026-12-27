import { createDatabase, type Database } from "@knit-arcade/database";
import { getMailpitUrls, startMailpit } from "@knit-arcade/test-services";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { readMessages, waitForTokens } from "./mailbox.ts";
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
  WRONG_PASSWORD,
} from "./start-identity.ts";
import { createWalletStandIn } from "./wallet-stand-in.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

let stores: Awaited<ReturnType<typeof startStores>>;
let mailpit: Awaited<ReturnType<typeof startMailpit>>;
let mailbox: string;
let ledger: Database;
let wallet: Awaited<ReturnType<typeof createWalletStandIn>>;
let platform: Awaited<ReturnType<typeof startIdentity>>;

beforeAll(async () => {
  [stores, mailpit] = await Promise.all([startStores(), startMailpit()]);
  const urls = getMailpitUrls(mailpit);
  mailbox = urls.mailbox;
  ledger = createDatabase({ url: stores.databaseUrl, onError: () => {} });
  wallet = await createWalletStandIn(ledger);
  platform = await startIdentity({
    stores,
    smtpUrl: urls.smtp,
    participants: [wallet],
    grantEmailBonus: wallet.grantEmailBonus,
  });
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await ledger.destroy();
  await Promise.all([stores[Symbol.asyncDispose](), mailpit.stop()]);
});

const change = (token: string | undefined, email: string, currentPassword = PASSWORD) =>
  platform.send("PUT", "/v1/account/email", { token, body: { email, currentPassword } });

const confirm = (token: string | undefined) =>
  platform.send("POST", "/v1/auth/email/confirm", { body: { token } });

const readAccount = async (token: string) =>
  Object(Object((await platform.send("GET", "/v1/account", { token })).body).account);

/** Asks for a new address and returns the secret of the link that arrives there. */
async function requestChange(token: string, email: string): Promise<string> {
  expect((await change(token, email)).status).toBe(202);
  const [link = ""] = await waitForTokens(mailbox, email.toLowerCase(), "/confirm-email");
  return link;
}

// [test:player-identity/fr-014#1]
describe("A change of the address", () => {
  it("takes effect after its confirmation, and the old address gets a notice", async () => {
    const { email, token } = await registerPlayer(platform);
    const [confirmation] = await waitForTokens(mailbox, email, "/confirm-email");
    await platform.send("POST", "/v1/auth/password-reset", { body: { email } });
    const [reset] = await waitForTokens(mailbox, email, "/reset-password");
    const changed = `Knit-${createEmail()}`;
    const answer = await change(token, ` ${changed} `);
    expect(answer.status).toBe(202);
    expect(answer.body).toMatchObject({ email, pendingEmail: changed, emailConfirmed: false });
    const [link] = await waitForTokens(mailbox, changed, "/confirm-email");

    // Until then, the old address stays in force, and its owner knows about the change.
    expect(await signIn(platform, changed)).toEqual({ code: "invalid_credentials" });
    expect(await signIn(platform, email)).toHaveProperty("token");
    const notice = await waitForNotice(email);
    expect(notice).toContain("change your password now");
    expect(notice).not.toContain("#token=");
    expect(notice).not.toContain(changed);

    expect((await confirm(link)).body).toEqual({ result: "confirmed" });
    expect(await readAccount(token)).toMatchObject({
      email: changed,
      emailConfirmed: true,
      pendingEmail: null,
    });
    expect(await signIn(platform, changed.toLowerCase())).toHaveProperty("token");
    expect(await signIn(platform, email)).toEqual({ code: "invalid_credentials" });
    // Whoever has the old mailbox can do nothing with its links.
    expect(readCode(await confirm(confirmation))).toBe("link_invalid");
    const body = { token: reset, newPassword: WRONG_PASSWORD };
    const refused = await platform.send("POST", "/v1/auth/password-reset/confirm", { body });
    expect(readCode(refused)).toBe("link_invalid");
    expect((await confirm(link)).body).toEqual({ result: "already_confirmed" });
    // The old address is free again.
    expect((await registerPlayer(platform, email)).token).toBeDefined();
  });

  it("works once and for 24 hours", async () => {
    const { email, token } = await registerPlayer(platform);
    const link = await requestChange(token, createEmail());
    platform.advance(DAY_MS);
    expect(readCode(await confirm(link))).toBe("link_invalid");
    expect(await readAccount(token)).toMatchObject({ email });

    const [first, second] = [createEmail(), createEmail()];
    const used = await requestChange(token, first);
    platform.advance(DAY_MS - 1);
    expect((await confirm(used)).status).toBe(200);
    expect((await confirm(await requestChange(token, second))).status).toBe(200);
    // The first address is not that of the account any more, and its link does not bring it back.
    expect(readCode(await confirm(used))).toBe("link_invalid");
    expect(await readAccount(token)).toMatchObject({ email: second });
  });

  it("replaces an earlier request", async () => {
    const { token } = await registerPlayer(platform);
    const [first, second] = [createEmail(), createEmail()];
    const older = await requestChange(token, first);
    const newer = await requestChange(token, second);
    expect(readCode(await confirm(older))).toBe("link_invalid");
    expect((await confirm(newer)).body).toEqual({ result: "confirmed" });
    expect(await readPlayer(platform, token)).toBe(second);
  });

  it("is refused without a session, with a wrong password, or for an address that cannot be used", async () => {
    const { email, token } = await registerPlayer(platform);
    const stranger = await registerPlayer(platform);
    const free = createEmail();
    expect(readCode(await change(undefined, free))).toBe("sign_in_required");
    const wrong = await change(token, free, WRONG_PASSWORD);
    expect(wrong.status).toBe(422);
    expect(readCode(wrong)).toBe("invalid_credentials");
    expect(readCode(await change(token, stranger.email.toUpperCase()))).toBe("email_taken");
    expect(readDetails(await change(token, email.toUpperCase()))).toEqual({
      fields: [{ field: "email", rule: "invalid" }],
    });
    expect(readDetails(await change(token, "purl", ""))).toEqual({
      fields: [
        { field: "email", rule: "invalid" },
        { field: "currentPassword", rule: "required" },
      ],
    });
    expect(await readAccount(token)).toMatchObject({ email, pendingEmail: null });
    expect(await readMessages(mailbox, free)).toEqual([]);
  });
});

/** The text of the message that says that somebody asked for another address. */
function waitForNotice(email: string): Promise<string> {
  return vi.waitFor(
    async () => {
      const messages = await readMessages(mailbox, email);
      const notice = messages.find(({ Subject }) => Subject.includes("about to change"));
      if (notice === undefined) throw new Error("The notice has not arrived");
      return notice.Text;
    },
    { timeout: 20_000, interval: 100 },
  );
}

// [test:player-identity/fr-014-taken#1]
it("gives an address to the first of two accounts that confirm it", async () => {
  const [first, second] = [await registerPlayer(platform), await registerPlayer(platform)];
  const wanted = createEmail();
  const links: string[] = [];
  for (const { token } of [first, second]) {
    expect((await change(token, wanted)).status).toBe(202);
    const tokens = await waitForTokens(mailbox, wanted, "/confirm-email", links.length + 1);
    links.push(tokens.find((link) => !links.includes(link)) ?? "");
  }
  const answers = await Promise.all(links.map(confirm));
  const winner = answers.findIndex(({ status }) => status === 200);
  const loser = 1 - winner;
  expect(answers[loser]?.status).toBe(409);
  expect(answers[loser] && readCode(answers[loser])).toBe("email_taken");
  const players = [first, second];
  expect(await readPlayer(platform, players[winner]?.token)).toBe(wanted);
  const kept = players[loser] ?? first;
  expect(await readAccount(kept.token)).toMatchObject({
    email: kept.email,
    pendingEmail: null,
    emailConfirmed: false,
  });
  expect(readCode(await confirm(links[loser]))).toBe("link_invalid");
  expect(await wallet.readPostings(kept.email)).toEqual([1000]);
});

// [test:player-identity/fr-013-change#1]
describe("The bonus after a change of the address", () => {
  it("is not granted again when the second address is confirmed", async () => {
    const { email, token } = await registerPlayer(platform);
    const [link] = await waitForTokens(mailbox, email, "/confirm-email");
    expect((await confirm(link)).body).toEqual({ result: "confirmed" });
    expect(await wallet.readPostings(email)).toEqual([1000, 500]);
    const changed = createEmail();
    expect((await confirm(await requestChange(token, changed))).body).toEqual({
      result: "confirmed",
    });
    expect(await wallet.readPostings(changed)).toEqual([1000, 500]);
  });

  it("is granted when the first confirmed address is the new one", async () => {
    const { token } = await registerPlayer(platform);
    const changed = createEmail();
    await confirm(await requestChange(token, changed));
    expect(await wallet.readPostings(changed)).toEqual([1000, 500]);
  });
});
