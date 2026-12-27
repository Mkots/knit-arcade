import { createDatabase, type Database } from "@knit-arcade/database";
import { getMailpitUrls, startMailpit } from "@knit-arcade/test-services";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { readMessages, waitForTokens } from "./mailbox.ts";
import {
  findAccountId,
  readCode,
  registerPlayer,
  startIdentity,
  startStores,
  startTogether,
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

beforeEach(() => wallet.setBroken(false));

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await ledger.destroy();
  await Promise.all([stores[Symbol.asyncDispose](), mailpit.stop()]);
});

const confirm = (token: string | undefined) =>
  platform.send("POST", "/v1/auth/email/confirm", { body: { token } });

const askAgain = (token: string | undefined) =>
  platform.send("POST", "/v1/account/email/verification", { token });

async function isConfirmed(session: string): Promise<boolean> {
  const { body } = await platform.send("GET", "/v1/account", { token: session });
  return Boolean(Object(Object(body).account).emailConfirmed);
}

async function registerWithLink() {
  const player = await registerPlayer(platform);
  const [link = ""] = await waitForTokens(mailbox, player.email, "/confirm-email");
  return { ...player, link };
}

// [test:player-identity/fr-012#1]
describe("The link for confirmation", () => {
  it("confirms the address on another device without a sign-in, and says so when it is repeated", async () => {
    const { link, token } = await registerWithLink();
    expect(await isConfirmed(token)).toBe(false);
    const first = await confirm(link);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ result: "confirmed" });
    // A link in an email never signs anybody in.
    expect(first.token).toBeUndefined();
    expect(await isConfirmed(token)).toBe(true);
    expect((await confirm(link)).body).toEqual({ result: "already_confirmed" });
    platform.advance(30 * DAY_MS - 1);
    expect((await confirm(link)).body).toEqual({ result: "already_confirmed" });
  });

  it("works for 24 hours, and the player can ask for another one", async () => {
    const { email, link, token } = await registerWithLink();
    platform.advance(DAY_MS);
    const refused = await confirm(link);
    expect(refused.status).toBe(410);
    expect(readCode(refused)).toBe("link_invalid");
    expect(await isConfirmed(token)).toBe(false);

    const answer = await askAgain(token);
    expect(answer.status).toBe(202);
    expect(answer.body).toEqual({});
    const [newer] = await waitForTokens(mailbox, email, "/confirm-email", 2);
    platform.advance(DAY_MS - 1);
    expect((await confirm(newer)).body).toEqual({ result: "confirmed" });
    // The expired one leads to the same statement now.
    expect((await confirm(link)).body).toEqual({ result: "already_confirmed" });

    expect((await askAgain(token)).status).toBe(202);
    const rows = await platform.database
      .selectFrom("platform.email_message")
      .select("id")
      .where("account_id", "=", await findAccountId(platform.database, email))
      .execute();
    expect(rows).toEqual([]);
    expect(await readMessages(mailbox, email)).toHaveLength(2);
  });

  it("does not need a player, but asking for another one does", async () => {
    expect(readCode(await confirm("x".repeat(43)))).toBe("link_invalid");
    expect(readCode(await confirm("short"))).toBe("invalid_request");
    const guest = await askAgain(undefined);
    expect(guest.status).toBe(401);
    expect(readCode(guest)).toBe("sign_in_required");
  });

  it("is refused while the account is blocked, and works afterwards", async () => {
    const { email, link } = await registerWithLink();
    const accountId = await findAccountId(platform.database, email);
    const about = { accountId, reason: "Insulting others", administratorId: "admin" };
    const { accounts } = platform.identity;
    const inTransaction = platform.database.transaction();
    await inTransaction.execute((tx) => accounts.blockAccount(tx, { ...about, endsAt: null }));
    expect(readCode(await confirm(link))).toBe("account_blocked");
    expect(await wallet.readPostings(email)).toEqual([1000]);
    await inTransaction.execute((tx) => accounts.unblockAccount(tx, about));
    expect((await confirm(link)).body).toEqual({ result: "confirmed" });
  });
});

// [test:player-identity/fr-013#1]
describe("The bonus for a confirmed address", () => {
  it("is granted once by two simultaneous confirmations", async () => {
    const { email, link } = await registerWithLink();
    expect(await wallet.readPostings(email)).toEqual([1000]);
    const answers = await startTogether(platform.database, email, [
      () => confirm(link),
      () => confirm(link),
    ]);
    const results = answers.map(({ body }) => String(Object(body).result));
    expect(results.toSorted()).toEqual(["already_confirmed", "confirmed"]);
    expect(await wallet.readPostings(email)).toEqual([1000, 500]);
  });

  it("is granted in the same step, or the address stays unconfirmed", async () => {
    const { email, link, token } = await registerWithLink();
    wallet.setBroken(true);
    expect((await confirm(link)).status).toBe(500);
    expect(await isConfirmed(token)).toBe(false);
    wallet.setBroken(false);
    expect((await confirm(link)).body).toEqual({ result: "confirmed" });
    expect(await wallet.readPostings(email)).toEqual([1000, 500]);
  });
});
