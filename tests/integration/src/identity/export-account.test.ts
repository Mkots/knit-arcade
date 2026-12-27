import type { AccountParticipant } from "@knit-arcade/api/identity";
import { createDatabase, type Database } from "@knit-arcade/database";
import { getMailpitUrls, startMailpit } from "@knit-arcade/test-services";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { waitForTokens } from "./mailbox.ts";
import { createRecordedWallet } from "./recorded-wallet.ts";
import {
  createEmail,
  findAccountId,
  PASSWORD,
  readCode,
  registerPlayer,
  signIn,
  startIdentity,
  startStores,
} from "./start-identity.ts";

const HOUR_MS = 60 * 60 * 1000;

let stores: Awaited<ReturnType<typeof startStores>>;
let mailpit: Awaited<ReturnType<typeof startMailpit>>;
let mailbox: string;
let ledger: Database;
let wallet: ReturnType<typeof createRecordedWallet>;
let platform: Awaited<ReturnType<typeof startIdentity>>;
/** What the module `quests` of the test does at an export. */
let deliver: NonNullable<AccountParticipant["exportAccount"]>;

const nothingToRemove = () => Promise.resolve();

beforeAll(async () => {
  [stores, mailpit] = await Promise.all([startStores(), startMailpit()]);
  const urls = getMailpitUrls(mailpit);
  mailbox = urls.mailbox;
  ledger = createDatabase({ url: stores.databaseUrl, onError: () => {} });
  wallet = createRecordedWallet(ledger);
  platform = await startIdentity({
    stores,
    smtpUrl: urls.smtp,
    participants: [
      {
        name: "quests",
        closeAccount: nothingToRemove,
        exportAccount: (tx, accountId) => deliver(tx, accountId),
      },
      wallet,
      { name: "administration", closeAccount: nothingToRemove },
    ],
  });
});

beforeEach(() => {
  deliver = () => Promise.resolve([]);
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await ledger.destroy();
  await Promise.all([stores[Symbol.asyncDispose](), mailpit.stop()]);
});

const exportAccount = (token: string | undefined) =>
  platform.send("POST", "/v1/account/export", { token });

// [test:player-identity/fr-016#1]
describe("An export", () => {
  it("has the data of all modules in one file, and no secret", async () => {
    const { email } = await registerPlayer(platform);
    const [link = ""] = await waitForTokens(mailbox, email, "/confirm-email");
    const accountId = await findAccountId(platform.database, email);
    const { accounts } = platform.identity;
    const about = { accountId, reason: "Insulting others", administratorId: "admin-17" };
    const registeredAt = platform.now().toISOString();
    const inTransaction = platform.database.transaction();
    await inTransaction.execute((tx) => accounts.blockAccount(tx, { ...about, endsAt: null }));
    platform.advance(HOUR_MS);
    const lift = { ...about, reason: "They apologized" };
    await inTransaction.execute((tx) => accounts.unblockAccount(tx, lift));
    const { token = "" } = await signIn(platform, email);
    const pending = createEmail();
    const change = { email: pending, currentPassword: PASSWORD };
    expect((await platform.send("PUT", "/v1/account/email", { token, body: change })).status).toBe(
      202,
    );
    await waitForTokens(mailbox, pending, "/confirm-email");

    const answer = await exportAccount(token);
    const now = platform.now().toISOString();
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toContain("application/json");
    expect(answer.headers.get("content-disposition")).toBe(
      `attachment; filename="knit-arcade-${now.slice(0, 10)}.json"`,
    );
    expect(answer.body).toEqual({
      format: 1,
      createdAt: now,
      modules: {
        account: {
          email,
          emailConfirmedAt: null,
          pendingEmail: { email: pending, requestedAt: now },
          nickname: expect.stringMatching(/^[A-Za-z]+\d{4}$/),
          registeredAt,
          signInSessions: [{ startedAt: now, lastUsedAt: now }],
          blocks: [{ from: registeredAt, until: now }],
          emails: expect.any(Array),
        },
        quests: [],
        wallet: {
          beads: 1000,
          stitches: 0,
          transactions: [expect.objectContaining({ kind: "starting_grant" })],
        },
      },
    });
    const { password_hash: hash } = await platform.database
      .selectFrom("platform.account")
      .select("password_hash")
      .where("id", "=", accountId)
      .executeTakeFirstOrThrow();
    const content = JSON.stringify(answer.body);
    for (const secret of [hash, token, link, accountId, about.reason, lift.reason, "admin-17"]) {
      expect(content).not.toContain(secret);
    }
  });

  it("shows one moment, also if something changes meanwhile", async () => {
    const { email, token } = await registerPlayer(platform);
    const accountId = await findAccountId(platform.database, email);
    deliver = async () => {
      // Another request of the player commits between the two modules.
      await wallet.correct(accountId, "Lost beads in a bug");
      return "changed";
    };
    const { body } = await exportAccount(token);
    expect(body).toMatchObject({ modules: { quests: "changed", wallet: { beads: 1000 } } });
    deliver = () => Promise.resolve([]);
    const next = await exportAccount(token);
    expect(next.body).toMatchObject({ modules: { wallet: { beads: 700 } } });
  });

  it("is only for the player", async () => {
    const answer = await exportAccount(undefined);
    expect(answer.status).toBe(401);
    expect(readCode(answer)).toBe("sign_in_required");
  });
});

// [test:player-identity/fr-016-incomplete#1]
it("fails as a whole if one module cannot deliver its data", async () => {
  const { email, token } = await registerPlayer(platform);
  const failures: (typeof deliver)[] = [
    () => Promise.reject(new Error("The quests are lost")),
    // The next module would find a transaction that is broken.
    (tx) =>
      tx
        .selectFrom("platform.account")
        .select((query) => query.val("x").as("nickname"))
        .where("id", "=", "no uuid")
        .execute(),
    () => Promise.resolve(undefined),
  ];
  // More often than the limit allows, because these do not count.
  for (const failure of [...failures, ...failures]) {
    deliver = failure;
    const answer = await exportAccount(token);
    expect(answer.status).toBe(503);
    expect(readCode(answer)).toBe("unavailable");
    expect(answer.headers.has("content-disposition")).toBe(false);
    expect(JSON.stringify(answer.body)).not.toContain(email);
  }
  expect(platform.logs()).toContain('"module":"quests"');
  deliver = () => Promise.resolve([]);
  expect((await exportAccount(token)).status).toBe(200);
});
