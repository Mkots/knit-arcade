import { randomUUID } from "node:crypto";

import type { AccountParticipant } from "@knit-arcade/api/identity";
import { createDatabase, type Database } from "@knit-arcade/database";
import { getMailpitUrls, startMailpit } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { describeCharge } from "../game-sessions/fixture.ts";
import { readMessages, waitForTokens } from "./mailbox.ts";
import { createRecordedWallet } from "./recorded-wallet.ts";
import {
  createEmail,
  findAccountId,
  PASSWORD,
  readCode,
  readDetails,
  readEverything,
  readPlayer,
  readTables,
  registerPlayer,
  signIn,
  startIdentity,
  startStores,
  startTogether,
  WRONG_PASSWORD,
} from "./start-identity.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

let stores: Awaited<ReturnType<typeof startStores>>;
let mailpit: Awaited<ReturnType<typeof startMailpit>>;
let mailbox: string;
let ledger: Database;
let wallet: ReturnType<typeof createRecordedWallet>;
let platform: Awaited<ReturnType<typeof startIdentity>>;
/** Runs while a deletion holds its locks. */
let duringDeletion: () => Promise<void>;

beforeAll(async () => {
  [stores, mailpit] = await Promise.all([startStores(), startMailpit()]);
  const urls = getMailpitUrls(mailpit);
  mailbox = urls.mailbox;
  ledger = createDatabase({ url: stores.databaseUrl, onError: () => {} });
  wallet = createRecordedWallet(ledger);
  await sql`create table public.open_session (account_id uuid)`.execute(ledger);
  platform = await startIdentity({
    stores,
    smtpUrl: urls.smtp,
    participants: [wallet, sessions],
    grantEmailBonus: wallet.grantEmailBonus,
  });
});

beforeEach(() => {
  duringDeletion = () => Promise.resolve();
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await ledger.destroy();
  await Promise.all([stores[Symbol.asyncDispose](), mailpit.stop()]);
});

/** Stands for the module of the paid sessions. */
const sessions: AccountParticipant = {
  name: "game-sessions",
  mayClose: async (tx, accountId) => {
    const { rows } = await sql`
      select from public.open_session where account_id = ${accountId}`.execute(tx);
    return rows.length > 0 ? "open_game_session" : undefined;
  },
  closeAccount: () => duringDeletion(),
};

/** Starts a paid session as its module does: with the account locked first. */
async function startPaidSession(accountId: string): Promise<{ status: number }> {
  return platform.database.transaction().execute(async (tx) => {
    try {
      await platform.identity.accounts.requireActiveAccount(tx, accountId);
    } catch {
      return { status: 401 };
    }
    await sql`insert into public.open_session values (${accountId})`.execute(tx);
    return { status: 201 };
  });
}

const close = (token: string | undefined, currentPassword = PASSWORD) =>
  platform.send("POST", "/v1/account/delete", { token, body: { currentPassword } });

const readNickname = async (token: string): Promise<string> => {
  const { body } = await platform.send("GET", "/v1/account", { token });
  return String(Object(Object(body).account).nickname);
};

/** The tables of the platform with a row about an account. */
const findTables = async (accountId: string): Promise<string[]> =>
  [...(await readTables(platform.database))]
    .filter(([, rows]) => rows.some((row) => row.includes(accountId)))
    .map(([name]) => name)
    .toSorted();

/** A player who has something in every module. */
async function createHistory() {
  const player = await registerPlayer(platform);
  const { email, token } = player;
  const accountId = await findAccountId(platform.database, email);
  const [link] = await waitForTokens(mailbox, email, "/confirm-email");
  await platform.send("POST", "/v1/auth/email/confirm", { body: { token: link } });
  await platform.send("POST", "/v1/auth/password-reset", { body: { email } });
  await waitForTokens(mailbox, email, "/reset-password");
  const nickname = await readNickname(token);
  await wallet.correct(accountId, `${nickname} wrote from ${email}`);
  await ledger
    .insertInto("platform.game_session")
    .values({
      ...describeCharge(accountId, platform.now()),
      state: "refunded",
      ended_at: platform.now(),
      refund_reason: "not_started",
      refund_amount: 50,
    })
    .execute();
  const pending = createEmail();
  const change = { email: pending, currentPassword: PASSWORD };
  expect((await platform.send("PUT", "/v1/account/email", { token, body: change })).status).toBe(
    202,
  );
  await waitForTokens(mailbox, pending, "/confirm-email");
  await platform.database
    .insertInto("platform.account_block")
    .values({
      id: randomUUID(),
      account_id: accountId,
      reason: `${email} insulted others`,
      blocked_by: "admin",
      starts_at: new Date(platform.now().getTime() - 2 * DAY_MS),
      ends_at: new Date(platform.now().getTime() - DAY_MS),
    })
    .execute();
  return { ...player, accountId, pending, nickname };
}

describe("A deletion", () => {
  it("with the password takes effect at once in all browsers", async () => {
    const { email, token } = await registerPlayer(platform);
    const { token: other } = await signIn(platform, email);
    const stranger = await registerPlayer(platform);
    const answer = await close(token);
    expect(answer.status).toBe(204);
    expect(answer.headers.get("x-session-end")).toBe("1");
    expect(await readPlayer(platform, token)).toBeUndefined();
    expect(await readPlayer(platform, other)).toBeUndefined();
    expect(await readPlayer(platform, stranger.token)).toBe(stranger.email);
    expect(await signIn(platform, email)).toEqual({ code: "invalid_credentials" });
    expect(readCode(await close(token))).toBe("sign_in_required");
  });

  it("is refused with a wrong password, without one, and without a session", async () => {
    const { email, token } = await registerPlayer(platform);
    const wrong = await close(token, WRONG_PASSWORD);
    expect(wrong.status).toBe(422);
    expect(readCode(wrong)).toBe("invalid_credentials");
    expect(readDetails(await close(token, ""))).toEqual({
      fields: [{ field: "currentPassword", rule: "required" }],
    });
    expect(readCode(await close(undefined))).toBe("sign_in_required");
    expect(await readPlayer(platform, token)).toBe(email);
  });

  it("is refused with the code of a module, and then changes nothing in any of them", async () => {
    const { email, token } = await registerPlayer(platform);
    const accountId = await findAccountId(platform.database, email);
    await startPaidSession(accountId);
    const refused = await close(token);
    expect(refused.status).toBe(409);
    expect(readCode(refused)).toBe("open_game_session");
    expect(await readPlayer(platform, token)).toBe(email);
    expect(await wallet.readPostings(email)).toEqual([1000]);

    await sql`delete from public.open_session where account_id = ${accountId}`.execute(ledger);
    duringDeletion = () => Promise.reject(new Error("The module fails"));
    expect((await close(token)).status).toBe(500);
    expect(await readPlayer(platform, token)).toBe(email);
    expect(await wallet.readPostings(email)).toEqual([1000]);
    duringDeletion = () => Promise.resolve();
    expect((await close(token)).status).toBe(204);
  });

  it("tells the other modules once", async () => {
    const { email, token } = await registerPlayer(platform);
    const accountId = await findAccountId(platform.database, email);
    const { token: other } = await signIn(platform, email);
    const answers = await startTogether(platform.database, email, [
      () => close(token),
      () => close(other),
    ]);
    expect(answers.map(({ status }) => String(status)).toSorted()).toEqual(["204", "401"]);
    const events = await platform.database
      .selectFrom("platform.outbox_event")
      .select(["name", "version", "payload", "occurred_at"])
      .where("account_id", "=", accountId)
      .execute();
    expect(events).toEqual([
      { name: "account.closed", version: 1, payload: {}, occurred_at: platform.now() },
    ]);
  });
});

it("never lets a deletion and the start of a paid session both succeed", async () => {
  const outcomes: string[] = [];
  for (let round = 0; round < 4; round += 1) {
    const { email, token } = await registerPlayer(platform);
    const accountId = await findAccountId(platform.database, email);
    const requests = [() => close(token), () => startPaidSession(accountId)];
    // Each of them comes first in half of the rounds.
    if (round % 2 === 1) requests.reverse();
    const answers = await startTogether<{ status: number }>(platform.database, email, requests);
    if (round % 2 === 1) answers.reverse();
    outcomes.push(answers.map(({ status }) => status).join());
  }
  for (const outcome of outcomes) expect(["204,401", "409,201"]).toContain(outcome);
});

// [test:player-identity/fr-018#1]
describe("After a deletion", () => {
  it("only records of value remain, and the address is free", async () => {
    const { email, token, accountId, nickname } = await createHistory();
    expect(await findTables(accountId)).toContain("email_link");
    expect((await close(token)).status).toBe(204);

    const account = await platform.database
      .selectFrom("platform.account")
      .selectAll()
      .where("id", "=", accountId)
      .executeTakeFirstOrThrow();
    const { id, closed_at: closedAt, ...rest } = account;
    expect(id).toBe(accountId);
    expect(closedAt).toEqual(platform.now());
    expect(Object.values(rest).every((value) => value === null)).toBe(true);
    // The account itself, the event about its deletion, and what explains the movement of value.
    expect(await findTables(accountId)).toEqual([
      "account",
      "game_session",
      "ledger_posting",
      "ledger_transaction",
      "outbox_event",
      "wallet",
      "wallet_correction",
    ]);

    const shown = await platform.database
      .transaction()
      .execute((tx) => platform.identity.accounts.publicAccounts(tx, { accountIds: [accountId] }));
    expect(shown).toEqual([]);
    const next = await registerPlayer(platform, email);
    expect(await readPlayer(platform, next.token)).toBe(email);
    expect(await readNickname(next.token)).not.toBe(nickname);
    expect(await wallet.readPostings(email)).toEqual([1000]);
  });

  it("no waiting email is sent, also if it was about to be written", async () => {
    const { email, token } = await registerPlayer(platform);
    await waitForTokens(mailbox, email, "/confirm-email");
    duringDeletion = async () => {
      const answer = await platform.send("POST", "/v1/auth/password-reset", { body: { email } });
      expect(answer.status).toBe(202);
      // The message was taken, and waits for the account.
      await vi.waitFor(async () => {
        const { rows } = await sql`
          select from pg_stat_activity where wait_event_type = 'Lock' and query like '%for key share'
        `.execute(ledger);
        expect(rows).toHaveLength(1);
      });
    };
    expect((await close(token)).status).toBe(204);
    await vi.waitFor(async () => {
      expect(await readEverything(platform.database)).not.toContain(email);
    });
    expect(await readMessages(mailbox, email)).toHaveLength(1);
  });

  it("the key of the registration does not bring the account back", async () => {
    const key = randomUUID();
    const body = { email: createEmail(), password: PASSWORD };
    const { token } = await platform.send("POST", "/v1/auth/register", { key, body });
    expect((await close(token)).status).toBe(204);
    const late = await platform.send("POST", "/v1/auth/register", { key, body });
    expect(readCode(late)).toBe("idempotency_conflict");
  });
});

// [test:player-identity/sc-002#1]
it("leaves no address and no nickname, and a ledger whose sum is zero", async () => {
  const { email, token, pending, nickname } = await createHistory();
  const personal = [email, pending, nickname].map((text) => text.toLowerCase());
  const before = (await readEverything(platform.database)).toLowerCase();
  for (const text of personal) expect(before).toContain(text);
  expect((await close(token)).status).toBe(204);
  const after = (await readEverything(platform.database)).toLowerCase();
  for (const text of personal) {
    expect(after).not.toContain(text);
    expect(platform.logs().toLowerCase()).not.toContain(text);
  }
  expect(await wallet.sumPostings()).toEqual([{ currency: "beads", sum: 0 }]);
});
