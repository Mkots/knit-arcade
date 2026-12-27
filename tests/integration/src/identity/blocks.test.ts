import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  findAccountId,
  readCode,
  readDetails,
  readPlayer,
  registerPlayer,
  signIn,
  startIdentity,
  startStores,
  startTogether,
  PASSWORD,
  WRONG_PASSWORD,
} from "./start-identity.ts";

const HOUR_MS = 60 * 60 * 1000;
const REASON = "Insulting others";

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

type Accounts = typeof platform.identity.accounts;
type Transaction = Parameters<Accounts["blockAccount"]>[0];

/** Calls a function as the module of the administration does: in a transaction of its own. */
const ask = <Result>(work: (accounts: Accounts, tx: Transaction) => Promise<Result>) =>
  platform.database.transaction().execute((tx) => work(platform.identity.accounts, tx));

const block = (accountId: string, endsAt: Date | null = null, reason = REASON) =>
  ask((accounts, tx) =>
    accounts.blockAccount(tx, { accountId, reason, endsAt, administratorId: "admin-1" }),
  );

const unblock = (accountId: string, reason = "They apologized") =>
  ask((accounts, tx) =>
    accounts.unblockAccount(tx, { accountId, reason, administratorId: "admin-2" }),
  );

const find = (search: Parameters<Accounts["findAccount"]>[1]) =>
  ask((accounts, tx) => accounts.findAccount(tx, search));

const isBlocked = async (accountId: string) =>
  (await ask((accounts, tx) => accounts.blockedAccounts(tx, platform.now()))).includes(accountId);

const inFuture = (milliseconds: number) => new Date(platform.now().getTime() + milliseconds);

async function createAccount() {
  const player = await registerPlayer(platform);
  return { ...player, id: await findAccountId(platform.database, player.email) };
}

const readRecord = (accountId: string) =>
  platform.database
    .selectFrom("platform.account_block")
    .select([
      "reason",
      "blocked_by",
      "starts_at",
      "ends_at",
      "lifted_at",
      "lifted_by",
      "lift_reason",
    ])
    .where("account_id", "=", accountId)
    .orderBy("starts_at")
    .execute();

// [test:player-identity/fr-019#1]
describe("A block", () => {
  it("ends all sessions, refuses the right password, and hides the player", async () => {
    const { id, email, token } = await createAccount();
    const { token: other } = await signIn(platform, email);
    const stranger = await createAccount();
    const show = (accountId: string) =>
      ask((accounts, tx) => accounts.publicAccounts(tx, { accountIds: [accountId] }));
    expect(await show(id)).toHaveLength(1);

    const endsAt = inFuture(HOUR_MS);
    expect(await block(id, endsAt)).toEqual({ status: "done", state: "blocked", endsAt });
    expect(await readSessions(id)).toEqual([]);
    expect(await readPlayer(platform, token)).toBeUndefined();
    expect(await readPlayer(platform, other)).toBeUndefined();
    const refused = await platform.send("POST", "/v1/auth/sign-in", {
      body: { email, password: PASSWORD },
    });
    expect(refused.status).toBe(403);
    expect(readCode(refused)).toBe("account_blocked");
    // The reason is not for the player.
    expect(readDetails(refused)).toEqual({ blockedUntil: endsAt.toISOString() });
    expect(JSON.stringify(refused.body)).not.toContain(REASON);
    expect(await signIn(platform, email, WRONG_PASSWORD)).toEqual({ code: "invalid_credentials" });
    expect(await show(id)).toEqual([]);
    expect(await isBlocked(id)).toBe(true);
    // Every operation that spends or grants something asks this first.
    await expect(
      ask((accounts, tx) => accounts.requireActiveAccount(tx, id)),
    ).rejects.toMatchObject({ code: "account_blocked" });

    expect(await readPlayer(platform, stranger.token)).toBe(stranger.email);
    expect(await isBlocked(stranger.id)).toBe(false);
  });

  it("without an end lasts until it is lifted, and both are recorded", async () => {
    const { id, email, token } = await createAccount();
    const startsAt = platform.now();
    await block(id);
    platform.advance(1000 * HOUR_MS);
    expect(await signIn(platform, email)).toEqual({ code: "account_blocked" });
    expect(await unblock(id)).toEqual({ status: "done", state: "active" });
    expect(await signIn(platform, email)).toHaveProperty("token");
    // The sessions of before do not come back.
    expect(await readPlayer(platform, token)).toBeUndefined();
    expect(await readRecord(id)).toEqual([
      {
        reason: REASON,
        blocked_by: "admin-1",
        starts_at: startsAt,
        ends_at: null,
        lifted_at: platform.now(),
        lifted_by: "admin-2",
        lift_reason: "They apologized",
      },
    ]);
    expect(await unblock(id)).toEqual({ status: "refused", code: "not_blocked" });
  });

  it("replaces the one that is in force, and both stay in the record", async () => {
    const { id, email } = await createAccount();
    await block(id);
    platform.advance(HOUR_MS);
    await block(id, inFuture(HOUR_MS), "A milder one after all");
    expect(await readRecord(id)).toMatchObject([
      { reason: REASON, lifted_at: platform.now(), lifted_by: null },
      { reason: "A milder one after all", lifted_at: null },
    ]);
    platform.advance(HOUR_MS);
    expect(await signIn(platform, email)).toHaveProperty("token");
  });

  it("needs a reason of 10 to 500 characters, as its lifting does", async () => {
    const { id } = await createAccount();
    const refused = { status: "refused", code: "invalid_request" };
    for (const reason of ["nine char", "   nine char   ", "x".repeat(501)]) {
      expect(await block(id, null, reason)).toEqual(refused);
      expect(await unblock(id, reason)).toEqual(refused);
    }
    expect(await isBlocked(id)).toBe(false);
    for (const reason of ["ten chars.", "\u{1F9F6}".repeat(500)]) {
      expect(await block(id, null, reason)).toMatchObject({ status: "done" });
      expect(await unblock(id, reason)).toMatchObject({ status: "done" });
    }
  });

  it("is not possible for an account that does not exist any more", async () => {
    const { id, token } = await createAccount();
    const body = { currentPassword: PASSWORD };
    expect((await platform.send("POST", "/v1/account/delete", { token, body })).status).toBe(204);
    expect(await block(id)).toEqual({ status: "refused", code: "not_found" });
    expect(await unblock(id)).toEqual({ status: "refused", code: "not_blocked" });
    expect(await find({ accountId: id })).toEqual({
      accountId: id,
      state: "closed",
      nickname: null,
      email: null,
      isEmailConfirmed: false,
      registeredAt: null,
      block: null,
    });
  });
});

it("leaves no session to a sign-in at the same time", async () => {
  const { id, email } = await createAccount();
  await startTogether<unknown>(platform.database, email, [
    () => signIn(platform, email),
    () => signIn(platform, email),
    () => block(id),
  ]);
  expect(await readSessions(id)).toEqual([]);
  expect(await signIn(platform, email)).toEqual({ code: "account_blocked" });
});

const readSessions = (accountId: string) =>
  platform.database
    .selectFrom("platform.sign_in_session")
    .select("account_id")
    .where("account_id", "=", accountId)
    .execute();

it("lets administrators find an account by a whole value", async () => {
  const { id, email } = await createAccount();
  const found = await find({ accountId: id });
  expect(found).toMatchObject({ accountId: id, email, state: "active", block: null });
  expect(found?.registeredAt).toEqual(platform.now());
  const nickname = found?.nickname ?? "";
  await block(id);
  const blocked = {
    ...found,
    state: "blocked",
    block: { startsAt: platform.now(), endsAt: null, reason: REASON },
  };
  expect(await find({ email: ` ${email.toUpperCase()} ` })).toEqual(blocked);
  expect(await find({ nickname: nickname.toLowerCase() })).toEqual(blocked);
  expect(await find({ nickname: nickname.slice(0, -1) })).toBeUndefined();
});

// [test:player-identity/fr-019-end#1]
it("stops by itself exactly at its end", async () => {
  const { id, email } = await createAccount();
  await block(id, inFuture(HOUR_MS));
  platform.advance(HOUR_MS - 1);
  expect(await signIn(platform, email)).toEqual({ code: "account_blocked" });
  expect(await isBlocked(id)).toBe(true);
  platform.advance(1);
  const { token } = await signIn(platform, email);
  expect(await readPlayer(platform, token)).toBe(email);
  expect(await isBlocked(id)).toBe(false);
  expect(await unblock(id)).toEqual({ status: "refused", code: "not_blocked" });
});

// [test:player-identity/fr-019-past#1]
it("refuses an end that is not in the future, without any effect", async () => {
  const { id, email, token } = await createAccount();
  for (const endsAt of [platform.now(), inFuture(-1)]) {
    expect(await block(id, endsAt)).toEqual({ status: "refused", code: "invalid_request" });
  }
  expect(await readPlayer(platform, token)).toBe(email);
  expect(await readRecord(id)).toEqual([]);
  // Not even one that is in force already.
  await block(id);
  await block(id, platform.now());
  expect(await isBlocked(id)).toBe(true);
});
